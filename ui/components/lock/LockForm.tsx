import Image from 'next/image'
import { ReactNode, useState } from 'react'
import {
  cleanAmount,
  formatAmount,
  formatWeek,
  lengthsOnOffer,
  lockPower,
  LockWeeks,
  msToWeek,
  weekToMs,
} from '@/lib/tokens/lockForm'
import Segmented from '../directory/Segmented'
import NetworkSelector from '../thirdweb/NetworkSelector'
import trade from '../mooney/MooneyTrade.module.css'
import styles from './Lock.module.css'

export type LockMode = 'add' | 'extend'

type LockFormProps = {
  /** The whole amount to have locked, as typed. */
  amount: string
  onAmount: (amount: string) => void
  week: number
  weeks: LockWeeks
  onWeek: (week: number) => void
  /** Seconds since 1970, or 0 until the page runs in the browser. */
  now: number
  disabled?: boolean
  /** MOONEY in the wallet. Left out when signed out or not loaded. */
  balance?: number
  onMax?: () => void
  /** An existing lock. The contract can add to it or extend it, one at a time. */
  locked?: { amount: number; until: number; mode: LockMode; onMode: (mode: LockMode) => void }
  /** The button, and anything to say about it. */
  children: ReactNode
}

/** How much to lock and until when, with the votes that gives. */
export default function LockForm({
  amount,
  onAmount,
  week,
  weeks,
  onWeek,
  now,
  disabled = false,
  balance,
  onMax,
  locked,
  children,
}: LockFormProps) {
  const [typing, setTyping] = useState(false)
  const total = parseFloat(amount) || 0
  const added = locked ? total - locked.amount : total
  const showAmount = !locked || locked.mode === 'add'
  const showDate = !locked || locked.mode === 'extend'
  const canExtend = weeks.first <= weeks.last
  const until = locked && (!showDate || !canExtend) ? locked.until : weekToMs(week) / 1000
  const power = now && total > 0 ? lockPower(total, until, now) : null
  const date = now ? formatWeek(msToWeek(until * 1000)) : '…'

  const network = <NetworkSelector compact tone="plain" />

  return (
    <div className={trade.card}>
      {locked && (
        <Segmented
          label="Change your lock"
          value={locked.mode}
          onChange={locked.onMode}
          options={[
            { value: 'add', label: 'Add MOONEY' },
            { value: 'extend', label: 'Extend' },
          ]}
        />
      )}

      {showAmount && (
        <div className={trade.leg}>
          <div className={trade.legHead}>
            <div className={trade.token}>
              <div className={trade.icon}>
                <Image src="/Original.png" width={20} height={20} alt="" />
              </div>
              <div>
                <label htmlFor="lock-amount" className={trade.label}>
                  {locked ? 'New total' : 'You lock'}
                </label>
                <p className={trade.symbol}>MOONEY</p>
              </div>
            </div>
            {network}
          </div>
          <div className={trade.amountRow}>
            <div className={trade.amount}>
              <input
                id="lock-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                disabled={disabled}
                value={
                  typing || !amount
                    ? amount.replace(/\.0$/, '')
                    : formatAmount(parseFloat(amount) || 0)
                }
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onChange={({ target }) => onAmount(cleanAmount(target.value))}
              />
            </div>
            {balance !== undefined && (
              <div className={trade.side}>
                <p className={trade.balance}>
                  {locked ? 'In your wallet' : 'Balance'}: {formatAmount(balance)}
                </p>
                <button type="button" className={trade.max} onClick={onMax} disabled={!balance}>
                  Max
                </button>
              </div>
            )}
          </div>
          {locked && (
            <p className={styles.note}>
              {added > 0
                ? `Adds ${formatAmount(added)} to the ${formatAmount(
                    locked.amount
                  )} you have locked.`
                : `You have ${formatAmount(
                    locked.amount
                  )} locked. Enter a higher total to add to it.`}
            </p>
          )}
        </div>
      )}

      {showDate && (
        <div className={trade.leg}>
          <div className={trade.legHead}>
            <div>
              <p className={trade.label}>
                {locked && canExtend ? 'New unlock date' : 'Locked until'}
              </p>
              <p className={styles.date}>{date}</p>
            </div>
            {locked && network}
          </div>
          {canExtend ? (
            <>
              <input
                type="range"
                className={styles.slider}
                aria-label="Locked until"
                aria-valuetext={date}
                min={weeks.first}
                max={weeks.last}
                step={1}
                value={week}
                disabled={disabled}
                onChange={({ target }) => onWeek(Number(target.value))}
              />
              <div className={styles.lengths} role="group" aria-label="Length">
                {lengthsOnOffer(now, weeks).map((length) => (
                  <button
                    key={length.label}
                    type="button"
                    className={styles.length}
                    aria-pressed={now > 0 && length.week === week}
                    disabled={disabled || !now}
                    onClick={() => onWeek(length.week)}
                  >
                    {length.label}
                  </button>
                ))}
              </div>
              <p className={styles.note}>
                {locked
                  ? 'A lock can get longer, never shorter.'
                  : "You can't take MOONEY out before this date. Locks end on Thursdays."}
              </p>
            </>
          ) : (
            <p className={styles.note}>
              This is the longest a lock can be: four years. You can extend it again as time passes.
            </p>
          )}
        </div>
      )}

      <div className={styles.results} aria-live="polite">
        <div className={trade.stat}>
          <p className={trade.statLabel}>vMOONEY</p>
          <p className={trade.statValue}>{power ? formatAmount(power.vMooney) : '–'}</p>
        </div>
        <div className={trade.stat}>
          <p className={trade.statLabel}>Voting power</p>
          <p className={trade.statValue}>{power ? formatAmount(power.votes) : '–'}</p>
        </div>
      </div>

      {children}
    </div>
  )
}
