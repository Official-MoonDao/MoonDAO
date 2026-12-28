import ConditionalTokensABI from 'const/abis/ConditionalTokens.json'
import DePrizeRedeemABI from 'const/abis/DePrizeRedeem.json'
import { CONDITIONAL_TOKEN_ADDRESSES } from 'const/config'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, prepareContractCall, type Chain } from 'thirdweb'
import { fireDePrizeConfetti } from '@/lib/deprize/confetti'
import { fmtEthWithUsd, formatPrizeTokenLabel, toEth } from '@/lib/deprize/format'
import { sendDePrizeTx } from '@/lib/deprize/tx'
import { useDePrizeChainGuard } from '@/lib/deprize/useDePrizeChainGuard'
import { useDePrizeLaunchpadToken } from '@/lib/deprize/useDePrizeLaunchpad'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import EthUsd from '@/components/deprize/EthUsd'
import { useDePrizeRedeemPreview } from '@/lib/deprize/useDePrizeRedeem'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

type ClaimPanelProps = {
  deprizeId: number
  chain: Chain
  account: any
  resolved: boolean
  isRefundVector: boolean
  winningTeamName?: string
  /** Juicebox project id this DePrize tops up — for the refund-token label. */
  jbProjectId?: number | bigint
  refreshNonce: number
  onDone: () => void
}

export default function ClaimPanel({
  deprizeId,
  chain,
  account,
  resolved,
  isRefundVector,
  winningTeamName,
  jbProjectId,
  refreshNonce,
  onDone,
}: ClaimPanelProps) {
  const launchpad = useDePrizeLaunchpadToken(jbProjectId, chain)
  const prizeToken = formatPrizeTokenLabel(launchpad.symbol)
  const userAddress = account?.address
  const [busy, setBusy] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const { wrongNetwork, chainLabel, switching, switchToChain, blockedByNetwork } =
    useDePrizeChainGuard(chain)
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  // Local success flag is per-session; clear it when the holder or DePrize changes
  // so a wallet switch cannot leave the previous address's "Claimed" UI stuck.
  useEffect(() => {
    setClaimed(false)
  }, [userAddress, deprizeId])

  const { helperAddress, helperConfigured, previewWei, approved } =
    useDePrizeRedeemPreview({
      deprizeId,
      chain,
      userAddress,
      resolved,
      refreshNonce,
    })

  const ctfAddress = CONDITIONAL_TOKEN_ADDRESSES[getChainSlug(chain)] ?? ''

  const helper = useMemo(
    () =>
      helperConfigured
        ? getContract({ client, chain, address: helperAddress, abi: DePrizeRedeemABI as any })
        : undefined,
    [helperConfigured, chain, helperAddress]
  )
  const ctf = useMemo(
    () =>
      ctfAddress
        ? getContract({ client, chain, address: ctfAddress, abi: ConditionalTokensABI as any })
        : undefined,
    [chain, ctfAddress]
  )

  if (!resolved) return null

  const claimEth = toEth(previewWei)
  const nothingToClaim = claimEth !== undefined && claimEth <= 0

  const approveHelper = async () => {
    if (!account || !ctf) return
    if (blockedByNetwork()) return
    setBusy(true)
    try {
      await sendDePrizeTx(
        account,
        prepareContractCall({
          contract: ctf,
          method: 'setApprovalForAll' as string,
          params: [helperAddress, true],
        })
      )
      toast.success('Approved. You can claim now.', { style: toastStyle })
      onDone()
    } catch (err: any) {
      toast.error(err?.shortMessage || err?.message || 'Approve failed.', {
        style: toastStyle,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  const claim = async () => {
    if (!account || !helper) return
    if (blockedByNetwork()) return
    setBusy(true)
    toast.loading('Claiming…', { id: 'claim', style: toastStyle })
    try {
      await sendDePrizeTx(
        account,
        prepareContractCall({
          contract: helper,
          method: 'redeem' as string,
          params: [BigInt(deprizeId)],
        })
      )
      toast.dismiss('claim')
      setClaimed(true)
      fireDePrizeConfetti()
      toast.success(
        claimEth !== undefined
          ? `Claimed ${fmtEthWithUsd(claimEth, ethPrice)}.`
          : 'Claimed.',
        { style: toastStyle, duration: 8000 }
      )
      onDone()
    } catch (err: any) {
      toast.dismiss('claim')
      console.error('[deprize] claim failed', err)
      toast.error(err?.shortMessage || err?.message || 'Claim failed.', {
        style: toastStyle,
        duration: 10000,
      })
    } finally {
      setBusy(false)
    }
  }

  const primary = `${home.button} ${p.full}`

  return (
    <section aria-label="Claim" className={`${p.standalone} ${p.panel}`}>
      <p className={p.listTitle}>
        {isRefundVector
          ? 'No winner. Every share pays the same amount.'
          : winningTeamName
          ? `${winningTeamName} won`
          : 'This prize has a result.'}
      </p>

      {!userAddress ? (
        <p>Connect your wallet to claim.</p>
      ) : !helperConfigured ? (
        <p className={p.note}>
          Claiming isn&apos;t set up on this network yet. You can still redeem your positions
          directly on the Conditional Tokens contract.
        </p>
      ) : nothingToClaim || claimed ? (
        <p className={p.claimSum}>{claimed ? 'Claimed' : 'Nothing to claim'}</p>
      ) : (
        <>
          <p className={p.claimSum}>
            {claimEth !== undefined ? (
              <EthUsd eth={claimEth} usdClassName={p.sub} />
            ) : (
              <span className={p.pulse} role="img" aria-label="Loading" />
            )}
          </p>
          {wrongNetwork ? (
            <button
              type="button"
              onClick={switchToChain}
              disabled={switching}
              className={primary}
            >
              {switching ? 'Switching…' : `Switch wallet to ${chainLabel}`}
            </button>
          ) : (
            <button
              type="button"
              onClick={approved ? claim : approveHelper}
              disabled={busy}
              className={primary}
            >
              {busy ? 'Working…' : approved ? 'Claim' : 'Approve'}
            </button>
          )}
        </>
      )}

      {isRefundVector && userAddress && (
        <p className={p.note}>
          This does not include the 5% that went to the prize pool. If you hold {prizeToken}
          {launchpad.name ? ` (${launchpad.name})` : ''}, you may be able to cash it in on this
          prize’s Juicebox project for a share of the pool in ETH.
        </p>
      )}
    </section>
  )
}
