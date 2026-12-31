import { DEFAULT_CHAIN_V5 } from 'const/config'
import { ReactNode, useState } from 'react'
import { formatEth, formatEthInUsd, listNames, NetworkTotal } from '@/lib/tokens/weeklyRewards'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import table from '@/components/layout/Table.module.css'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import styles from './WeeklyRewards.module.css'

export type NetworkRow = {
  network: string
  /** Formatted, or null when it could not be read. */
  vMooney: string | null
  hasVMooney: boolean
  /** null when it could not be read. */
  checkedIn: boolean | null
}

export type WalletState =
  | 'signed-out'
  /** Signed in, but the wallet itself has not connected yet. */
  | 'connecting'
  | 'no-wallet'
  | 'reading'
  | 'unreadable'
  | 'no-vmooney'
  | 'ready'

export type WeeklyRewardsProps = {
  /** null while loading, here and below. */
  pool: NetworkTotal | null
  checkIns: NetworkTotal | null
  /** Milliseconds, 0 when a payout is due now, null when nobody has checked in yet. */
  payout: { at: number | null; missing: string[]; unreadable: boolean } | null
  estimate: NetworkTotal | null
  ethPrice?: number | null
  wallet: WalletState
  /** The wallet on each network, and the networks that could not be read. */
  rows: NetworkRow[] | null
  missingRows: string[]
  isCheckedIn: boolean
  checkInDisabled: boolean
  onCheckIn: () => Promise<void>
  onRetry: () => Promise<void>
}

const UNREADABLE = 'Could not be read'

function RetryButton({ onRetry, look }: { onRetry: () => Promise<void>; look: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={look}
      aria-disabled={busy}
      onClick={async () => {
        if (busy) return
        setBusy(true)
        await onRetry().catch(() => {})
        setBusy(false)
      }}
    >
      {busy ? 'Trying again…' : 'Try again'}
    </button>
  )
}

function Fact({ label, value, aside }: { label: string; value?: string; aside?: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.value}>
        {value ?? (
          <span className={styles.waiting} role="status" aria-label={`Loading: ${label}`} />
        )}
      </dd>
      {aside && <dd className={styles.aside}>{aside}</dd>}
    </div>
  )
}

const couldNotRead = (networks: string[]) =>
  networks.length > 0 ? `${listNames(networks)} could not be read.` : ''

/** A total that leaves networks out says so. One of 0 says nothing, so it is not shown. */
function readTotal({ total, missing }: NetworkTotal, format: (total: bigint) => string) {
  if (total === null || (missing.length > 0 && total === BigInt(0))) return UNREADABLE
  return missing.length > 0 ? `At least ${format(total)}` : format(total)
}

function ThisWeek({
  pool,
  checkIns,
  payout,
  estimate,
  ethPrice,
  showEstimate,
  isCheckedIn,
  onRetry,
}: Pick<
  WeeklyRewardsProps,
  'pool' | 'checkIns' | 'payout' | 'estimate' | 'ethPrice' | 'isCheckedIn' | 'onRetry'
> & { showEstimate: boolean }) {
  const eth = (read: NetworkTotal | null, note?: string) => {
    if (!read) return {}
    const value = readTotal(read, formatEth)
    const usd = read.total === null ? null : formatEthInUsd(read.total, ethPrice)
    const aside = [
      value !== UNREADABLE && usd && `About ${usd}.`,
      value !== UNREADABLE && note,
      read.total !== null && couldNotRead(read.missing),
    ].filter(Boolean)
    return { value, aside: aside.join(' ') }
  }

  const payoutFact = () => {
    if (!payout) return {}
    if (payout.unreadable) return { value: UNREADABLE }
    const missing = couldNotRead(payout.missing)
    if (payout.at === null) return { value: 'After the first check-in', aside: missing }
    if (payout.at === 0) return { value: 'Due now', aside: missing }
    const day = new Date(payout.at).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    })
    const time = new Date(payout.at).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    })
    return { value: day, aside: `Some time after ${time} your time. ${missing}` }
  }

  const failed =
    [pool, checkIns, showEstimate ? estimate : null].some((read) => read?.missing.length) ||
    Boolean(payout?.missing.length)

  return (
    <section className={styles.week}>
      <h2 className={styles.heading}>This week</h2>
      <dl className={styles.facts}>
        {showEstimate && (
          <Fact
            label="Your estimated share"
            {...eth(
              estimate,
              isCheckedIn
                ? 'It changes as fees come in and others check in.'
                : 'If you check in now.'
            )}
          />
        )}
        <Fact label="Reward pool" {...eth(pool)} />
        <Fact
          label="Check-ins so far"
          value={checkIns ? readTotal(checkIns, (total) => total.toLocaleString()) : undefined}
          aside={checkIns?.total != null ? couldNotRead(checkIns.missing) : undefined}
        />
        <Fact label="Next payout" {...payoutFact()} />
      </dl>
      {failed && (
        <div className={styles.failed} role="status">
          <RetryButton look={form.small} onRetry={onRetry} />
        </div>
      )}
    </section>
  )
}

function CheckIn(props: WeeklyRewardsProps) {
  const { wallet, rows, isCheckedIn, checkInDisabled, onCheckIn, onRetry } = props

  const card = (heading: string, text: ReactNode, action?: ReactNode) => (
    <section className={styles.card}>
      <div>
        <h2 className={styles.heading}>{heading}</h2>
        <p className={styles.note}>{text}</p>
      </div>
      {action}
    </section>
  )

  if (wallet === 'signed-out') {
    return card(
      'Sign in to check in',
      'Use the account that holds your vMOONEY.',
      <PrivyWeb3Button v5 requiredChain={DEFAULT_CHAIN_V5} label="Sign in" action={() => {}} />
    )
  }
  if (wallet === 'connecting') return card('Check in for this week', 'Connecting to your wallet…')
  if (wallet === 'no-wallet') {
    return card('Your wallet isn’t connected', 'Unlock it, then reload this page.')
  }
  if (wallet === 'no-vmooney') {
    return card(
      'Lock MOONEY to take part',
      'Only vMOONEY holders share the weekly rewards. You get vMOONEY by locking MOONEY.',
      <CitizenButton href="/lock">Lock MOONEY</CitizenButton>
    )
  }
  if (wallet === 'unreadable' || (wallet === 'ready' && rows?.length === 0)) {
    return card(
      'Your vMOONEY could not be read',
      'Nothing in your wallet has changed. Try again in a moment.',
      <RetryButton look={home.ghost} onRetry={onRetry} />
    )
  }
  if (wallet === 'reading' || !rows) {
    return card('Check in for this week', 'Reading your vMOONEY on each network…')
  }

  const waiting = rows.filter((row) => row.hasVMooney && !row.checkedIn).map((row) => row.network)

  if (!rows.some((row) => row.hasVMooney)) {
    return unreadNetworks(props).length > 0
      ? card(
          'Your vMOONEY could not be found',
          `${couldNotRead(unreadNetworks(props))} It may be there. Try again in a moment.`,
          <RetryButton look={home.ghost} onRetry={onRetry} />
        )
      : card(
          'Your vMOONEY is on another network',
          `Weekly rewards go to vMOONEY held on ${listNames(rows.map((row) => row.network))}.`
        )
  }
  if (isCheckedIn) {
    return card(
      'You’re checked in for this week',
      'Your share goes to your wallet on its own after the week ends. Check in again next week.'
    )
  }
  return card(
    'Check in for this week',
    waiting.length > 1
      ? `Sign one transaction on each of ${listNames(
          waiting
        )}. Your wallet will ask you to switch networks.`
      : `Sign one transaction${
          waiting.length ? ` on ${waiting[0]}` : ''
        }. Your wallet may ask you to switch networks.`,
    <PrivyWeb3Button
      skipNetworkCheck
      action={onCheckIn}
      label="Check in"
      loadingLabel="Checking in…"
      isDisabled={checkInDisabled}
    />
  )
}

const isUnread = (row: NetworkRow) =>
  row.vMooney === null || (row.hasVMooney && row.checkedIn === null)

const unreadNetworks = ({ rows, missingRows }: WeeklyRewardsProps) => [
  ...missingRows,
  ...(rows ?? []).filter(isUnread).map((row) => row.network),
]

/** What this wallet holds on each network, and whether it is in for the week. */
function YourNetworks(props: WeeklyRewardsProps) {
  const { rows, onRetry } = props
  if (!rows?.length) return null
  const unread = unreadNetworks(props)

  return (
    <section className={styles.networks}>
      <h2 className={styles.heading}>Your vMOONEY</h2>
      <div className={table.scroll} role="region" aria-label="Your vMOONEY" tabIndex={0}>
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Network</th>
              <th scope="col" className={table.number}>
                vMOONEY
              </th>
              <th scope="col">This week</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.network}>
                <th scope="row">{row.network}</th>
                <td className={table.number}>{row.vMooney ?? 'Not read'}</td>
                <td>
                  {isUnread(row) ? (
                    'Unknown'
                  ) : !row.hasVMooney ? (
                    <span className={table.quiet}>None here</span>
                  ) : row.checkedIn ? (
                    <span className={table.good}>Checked in</span>
                  ) : (
                    <span className={table.warn}>Not yet</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unread.length > 0 && (
        <div className={`${form.notice} ${styles.unread}`} data-tone="warn" role="status">
          <p>{couldNotRead(unread)} A check-in there may not show.</p>
          <RetryButton look={form.quiet} onRetry={onRetry} />
        </div>
      )}
    </section>
  )
}

/** Everything under the header of /fees. Works out nothing itself: the page passes it in. */
export default function WeeklyRewards(props: WeeklyRewardsProps) {
  const holder = props.wallet === 'ready'
  const nothingHere = props.rows?.every((row) => !row.hasVMooney) ?? false

  return (
    <>
      <CheckIn {...props} />
      <ThisWeek {...props} showEstimate={holder && !nothingHere} />
      {holder && <YourNetworks {...props} />}

      <section className={styles.how}>
        <h2 className={home.title}>How it works</h2>
        <p className={styles.note}>
          MoonDAO owns MOONEY/ETH pools on Ethereum, Arbitrum and Base that collect trading fees.
          Each week, the ETH collected on a network is split among the vMOONEY holders who checked
          in there, in proportion to their vMOONEY. Providing liquidity yourself does not earn these
          rewards.
        </p>
        <ol className={styles.steps}>
          <li>
            <h3>Lock MOONEY</h3>
            <p>
              You get vMOONEY for it. The more you lock, and the longer, the more vMOONEY you get
              and the larger your share.
            </p>
          </li>
          <li>
            <h3>Check in every week</h3>
            <p>Sign one transaction on each network where you hold vMOONEY.</p>
          </li>
          <li>
            <h3>Get ETH</h3>
            <p>
              Each network pays out about a week after its last payout. The ETH goes straight to the
              wallets that checked in there, so there is nothing to claim.
            </p>
          </li>
        </ol>
        <div className={styles.links}>
          <CitizenButton href="/lock" variant="link">
            Lock MOONEY
          </CitizenButton>
          <CitizenButton href="/mooney" variant="link">
            What MOONEY is
          </CitizenButton>
          {props.wallet !== 'signed-out' && (
            <CitizenButton href="/dashboard" variant="link">
              Your dashboard
            </CitizenButton>
          )}
        </div>
      </section>
    </>
  )
}
