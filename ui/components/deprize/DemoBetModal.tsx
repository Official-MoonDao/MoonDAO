import { useState } from 'react'
import toast from 'react-hot-toast'
import { fireDePrizeConfetti } from '@/lib/deprize/confetti'
import { fmt } from '@/lib/deprize/format'
import { placeMockBet } from '@/lib/deprize/mockMarket'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import PrizeDialog from '@/components/deprize/PrizeDialog'
import { TOUCH } from '@/components/deprize/detail/primitives'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

type DemoBetModalProps = {
  sharedGoalId: string
  projectIds: string[]
  impliedOdds: Record<string, number> | undefined
  projectId: string
  teamName: string
  probability: number
  address: string | undefined
  onClose: () => void
  onDone: () => void
}

/**
 * Simulated bet for capability races without a bound on-chain DePrize market
 * yet. Visually mirrors `BetModal` so the demo flow feels like the real one,
 * but never touches a wallet — it just writes to the local demo ledger in
 * `lib/deprize/mockMarket.ts`. Clearly labeled everywhere so nobody mistakes
 * it for a real transaction.
 */
export default function DemoBetModal({
  sharedGoalId,
  projectIds,
  impliedOdds,
  projectId,
  teamName,
  probability,
  address,
  onClose,
  onDone,
}: DemoBetModalProps) {
  const [betAmount, setBetAmount] = useState('')
  const [busy, setBusy] = useState(false)

  const betAmountNum = Number(betAmount) || 0
  const price = Math.max(probability / 100, 0.01)
  const projectedQty = betAmountNum > 0 ? betAmountNum / price : undefined

  const placeBet = () => {
    if (betAmountNum <= 0) {
      toast.error('Enter an amount to bet.', { style: toastStyle })
      return
    }
    setBusy(true)
    try {
      const { qty } = placeMockBet(
        sharedGoalId,
        projectIds,
        impliedOdds,
        projectId,
        address,
        betAmountNum
      )
      fireDePrizeConfetti()
      toast.success(
        `Demo bet placed on ${teamName}: ${fmt(betAmountNum)} ETH → up to ≈ ${fmt(
          qty
        )} ETH if it wins.`,
        { style: toastStyle, duration: 8000 }
      )
      onDone()
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <PrizeDialog
      id="deprize-demo-bet"
      title={`Back ${teamName}`}
      kicker="Demo"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={placeBet}
          disabled={busy || betAmountNum <= 0}
          className={`${home.button} ${p.full}`}
        >
          {busy
            ? 'Placing demo bet…'
            : betAmountNum > 0
            ? `Place a demo bet of ${fmt(betAmountNum)} ETH`
            : 'Enter an amount'}
        </button>
      }
    >
      <p>
        This race has no live market yet, so the bet is only for practice and no ETH moves. It
        changes the odds and your position in this browser only.
      </p>
      <div>
        <label htmlFor="deprize-demo-amount" className={p.label}>
          Demo amount
        </label>
        <div className={p.amountBox}>
          <div className={p.amountRow}>
            <input
              id="deprize-demo-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              autoFocus
              value={betAmount}
              onChange={(e) => setBetAmount(e.target.value)}
              placeholder="0"
              className="text-3xl"
            />
            <span className={p.unit}>ETH</span>
          </div>
        </div>
        <div className={`${p.presets} mt-2`}>
          {['0.01', '0.05', '0.1'].map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setBetAmount(a)}
              className={`${p.small} ${TOUCH}`}
            >
              {a} ETH
            </button>
          ))}
        </div>
      </div>
      <dl className={p.lines}>
        <div className={p.line}>
          <dt>Chance to win</dt>
          <dd>{Number.isFinite(probability) ? `${fmt(probability, 0)}%` : '—'}</dd>
        </div>
        {projectedQty !== undefined && (
          <div className={p.line}>
            <dt>Demo payout if it wins</dt>
            <dd>about {fmt(projectedQty)} ETH</dd>
          </div>
        )}
      </dl>
    </PrizeDialog>
  )
}
