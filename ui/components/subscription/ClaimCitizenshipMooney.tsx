import { DEFAULT_CHAIN_V5, MOONEY_ADDRESSES, VMOONEY_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, readContract } from 'thirdweb'
import { ethers5Adapter } from 'thirdweb/adapters/ethers5'
import { citizenCheckoutLogAddresses } from '@/lib/subscription/citizenCheckout'
import {
  claimableCitizenshipMooney,
  clearClaimCeiling,
  clearUnlockedCitizenshipMooney,
  decodeDepositLog,
  decodeStakeLog,
  formatMooneyAmount,
  mergeCitizenshipMooneyClaim,
  noteCitizenshipMooneyLocked,
  readClaimCeiling,
  readUnlockedCitizenshipMooney,
  type CitizenshipMooneyLog,
} from '@/lib/subscription/citizenshipMooneyClaim'
import {
  lockHeldMooney,
  readHeldMooney,
  releaseHeldMooney,
  type HeldMooney,
} from '@/lib/subscription/heldCitizenshipMooney'
import { lockCitizenshipMooney, MOONEY_ABI } from '@/lib/subscription/lockCitizenshipMooney'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Renewal.module.css'

type ClaimView =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'claim'; amount: bigint; pending: bigint; shortfall: boolean }
  | { kind: 'missing' }
  | { kind: 'held'; held: HeldMooney }

async function logsFor(address: string, topic: string, wallet: string): Promise<any[]> {
  const provider = ethers5Adapter.provider.toEthers({
    client,
    chain: DEFAULT_CHAIN_V5,
  })
  return provider.getLogs({
    address,
    fromBlock: 0,
    toBlock: 'latest',
    topics: [topic, ethers.utils.hexZeroPad(wallet, 32)],
  })
}

/** A new purchase can take a few seconds to show up in a read. */
const READ_AGAIN_MS = 2000
const READ_AGAIN_TIMES = 4

/**
 * Pending citizenship MOONEY that an earlier checkout sent to the wallet. A failed log read keeps the amount saved at mint
 * time when the wallet still holds it. A successful read that shows the stake
 * was locked clears that saved amount.
 */
export async function resolveCitizenshipMooneyClaim(wallet: string): Promise<ClaimView> {
  const saved = readUnlockedCitizenshipMooney(wallet)
  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const mooneyAddress = MOONEY_ADDRESSES[chainSlug]
  let balance = BigInt(0)
  if (mooneyAddress) {
    try {
      const raw = await readContract({
        contract: getContract({
          client,
          address: mooneyAddress,
          chain: DEFAULT_CHAIN_V5,
          abi: MOONEY_ABI as any,
        }),
        method: 'balanceOf' as string,
        params: [wallet],
      })
      balance = BigInt(raw as any)
    } catch (err) {
      console.error('Failed to read MOONEY balance', err)
    }
  }

  let chainAmount = BigInt(0)
  let chainOk = false
  let sawStake = false
  // Every checkout emits the same Stake event, and a wallet can hold unlocked
  // MOONEY from several, so their logs are merged. That holds while sales are paused.
  const checkouts = citizenCheckoutLogAddresses(chainSlug)
  const ve = VMOONEY_ADDRESSES[chainSlug]
  if (checkouts.length > 0 && ve) {
    try {
      // An undeployed address simply has no logs; a failed read lands in the
      // outer catch so a saved claim is never cleared on partial data.
      const [stakeLogGroups, depositLogs] = await Promise.all([
        Promise.all(
          checkouts.map((checkout) =>
            logsFor(checkout, ethers.utils.id('Stake(address,uint256,bool)'), wallet)
          )
        ),
        logsFor(ve, ethers.utils.id('Deposit(address,uint256,uint256,int128,uint256)'), wallet),
      ])
      const stakeLogs = stakeLogGroups.flat()
      const stakes = stakeLogs
        .map((log) => decodeStakeLog(log))
        .filter((log): log is CitizenshipMooneyLog => log != null)
      const deposits = depositLogs
        .map((log) => decodeDepositLog(log))
        .filter((log): log is CitizenshipMooneyLog => log != null)
      sawStake = stakes.some((stake) => !stake.locked)
      chainAmount = claimableCitizenshipMooney(stakes, deposits)
      chainOk = true
    } catch (err) {
      console.error('Failed to read citizenship MOONEY stakes', err)
    }
  }

  const merged = mergeCitizenshipMooneyClaim({
    saved,
    chainAmount,
    chainOk,
    sawStake,
    balance,
    ceiling: readClaimCeiling(wallet),
  })
  if (merged.clearSaved) clearUnlockedCitizenshipMooney(wallet)
  if (merged.clearCeiling) clearClaimCeiling(wallet)

  if (merged.pending <= BigInt(0)) return { kind: 'hidden' }
  if (balance <= BigInt(0)) return { kind: 'missing' }
  return {
    kind: 'claim',
    pending: merged.pending,
    amount: balance < merged.pending ? balance : merged.pending,
    shortfall: balance < merged.pending,
  }
}

type ClaimCitizenshipMooneyProps = {
  address?: string
  /** Matches the sign-up screens instead of the dashboard. */
  plain?: boolean
}

export default function ClaimCitizenshipMooney({
  address,
  plain = false,
}: ClaimCitizenshipMooneyProps) {
  const account = useActiveAccount()
  const [view, setView] = useState<ClaimView>({ kind: 'loading' })
  const [refreshKey, setRefreshKey] = useState(0)
  const [heldDone, setHeldDone] = useState(false)

  useEffect(() => {
    if (!address) {
      setView({ kind: 'hidden' })
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async (triesLeft: number) => {
      // Once it is locked, a read that has not caught up must not offer it again.
      const held = heldDone ? null : await readHeldMooney(DEFAULT_CHAIN_V5, address)
      const next: ClaimView = held
        ? { kind: 'held', held }
        : await resolveCitizenshipMooneyClaim(address)
      if (cancelled) return
      if (next.kind === 'hidden' && triesLeft > 0) {
        timer = setTimeout(() => void load(triesLeft - 1), READ_AGAIN_MS)
        return
      }
      setView(next)
    }
    void load(plain && refreshKey === 0 ? READ_AGAIN_TIMES : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [address, refreshKey, heldDone, plain])

  if (!address || view.kind === 'hidden') return null
  if (view.kind === 'loading') {
    // Right after a purchase the claim is expected, so its space is held and
    // nothing below it moves under someone's finger.
    return plain ? <div aria-hidden className={`${styles.claim} ${styles.holding}`} /> : null
  }

  const move = (send: typeof lockHeldMooney, done: string, failed: string) => async () => {
    if (!account) throw new Error('Connect a wallet to lock MOONEY')
    try {
      await send({ account, chain: DEFAULT_CHAIN_V5 })
      toast.success(done)
      setHeldDone(true)
      setRefreshKey((key) => key + 1)
    } catch (err: any) {
      const detail = `${err?.reason || ''} ${err?.message || ''}`
      toast.error(
        /reject|denied|cancel/i.test(detail)
          ? 'Cancelled. Your MOONEY is still held for you.'
          : /NO_MOONEY_TO_OPEN_A_LOCK/.test(detail)
          ? 'Opening a lock takes a little MOONEY in your wallet. Get 1 MOONEY, then try again.'
          : failed
      )
      throw err
    }
  }

  return (
    <div id="claim-citizenship-mooney" className={styles.claim}>
      <h3 className={`${home.title} ${styles.claimTitle}`}>Claim your voting power</h3>
      {view.kind === 'held' ? (
        <>
          <p className={styles.text}>
            {formatMooneyAmount(view.held.amount)} MOONEY from your citizenship is held for you.
            Lock it for a year to get vMOONEY voting power. Your wallet may ask you to confirm three
            or four times.
          </p>
          <PrivyWeb3Button
            id="claim-citizenship-mooney-button"
            label="Lock MOONEY"
            loadingLabel="Locking…"
            requiredChain={DEFAULT_CHAIN_V5}
            className={plain ? 'w-full' : ''}
            action={move(
              lockHeldMooney,
              'Locked. You have vMOONEY voting power.',
              'Could not finish locking. Your MOONEY is safe. Try again to continue.'
            )}
          />
          {view.held.releaseAt * 1000 <= Date.now() ? (
            <PrivyWeb3Button
              id="release-citizenship-mooney-button"
              label="Move it to my wallet instead"
              loadingLabel="Moving…"
              requiredChain={DEFAULT_CHAIN_V5}
              noGradient
              noPadding
              className={styles.release}
              action={move(
                releaseHeldMooney,
                'Done. The MOONEY is in your wallet.',
                'Could not move it. Your MOONEY is still held for you.'
              )}
            />
          ) : (
            <p className={styles.text}>
              If you’d rather not lock it, you can move it to your wallet from{' '}
              {new Date(view.held.releaseAt * 1000).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
              .
            </p>
          )}
        </>
      ) : view.kind === 'missing' ? (
        <p className={styles.text}>
          The MOONEY from your citizenship is no longer in this wallet, so it can’t be locked for
          voting power.
        </p>
      ) : (
        <>
          <p className={styles.text}>
            Your citizenship bought {formatMooneyAmount(view.pending)} MOONEY. Lock it for one year
            to get vMOONEY voting power.
            {view.shortfall
              ? ` Some of it has left this wallet. This locks the ${formatMooneyAmount(
                  view.amount
                )} still here.`
              : ''}
          </p>
          <PrivyWeb3Button
            id="claim-citizenship-mooney-button"
            label="Lock MOONEY"
            loadingLabel="Locking…"
            requiredChain={DEFAULT_CHAIN_V5}
            className={plain ? 'w-full' : ''}
            action={async () => {
              if (!account || view.kind !== 'claim')
                throw new Error('Connect a wallet to lock MOONEY')
              try {
                await lockCitizenshipMooney({
                  account,
                  chain: DEFAULT_CHAIN_V5,
                  amount: view.amount,
                })
                noteCitizenshipMooneyLocked(address, view.amount, view.pending)
                toast.success('Locked. You have vMOONEY voting power.')
                setRefreshKey((key) => key + 1)
              } catch (err: any) {
                const detail = `${err?.reason || ''} ${err?.message || ''}`
                toast.error(
                  /reject|denied|cancel/i.test(detail)
                    ? 'Lock cancelled. The MOONEY is still in your wallet.'
                    : 'Could not lock that MOONEY. It is still in your wallet.'
                )
                throw err
              }
            }}
          />
        </>
      )}
    </div>
  )
}
