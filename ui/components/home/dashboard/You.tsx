import { PROJECT_CYCLE } from 'const/config'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { earnedLabel, type MyContributions } from '@/lib/contributions/mine'
import { communityRewardPool } from '@/lib/contributions/rewardPool'
import { picksSinceLastVisit } from '@/lib/dashboard/newPicks'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import d from './Dashboard.module.css'

type Stat = { key: string; figure: string; label: string; note?: string; isNew?: boolean }

const count = (n: number) => n.toLocaleString('en-US')
/** 327,674 as 328K. */
const short = (n: number) =>
  n.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 3 })

/** What came of this citizen's work. Any number that can't be read is left out. */
export default function You({
  address,
  profileHref,
  inviteEth,
  settledIn,
}: {
  address: string
  profileHref: string | null
  /** Paid for friends they invited. */
  inviteEth: number
  /** False for someone brand new, who has enough to take in without an empty card. */
  settledIn: boolean
}) {
  const [mine, setMine] = useState<MyContributions | null>(null)
  const [newPicks, setNewPicks] = useState(0)
  const { data: ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  useEffect(() => {
    setMine(null)
    setNewPicks(0)
    let cancelled = false
    fetch(`/api/contributions/mine?${new URLSearchParams({ wallet: address })}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: MyContributions | null) => {
        if (cancelled || !body) return
        setMine(body)
        if (body.picks != null) setNewPicks(picksSinceLastVisit(address, body.picks))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [address])

  if (!mine) return null

  const { total, thisQuarter, cycleId, picks, share } = mine
  const ethPaid = mine.earned.eth + inviteEth
  const earned = earnedLabel({ eth: ethPaid, usd: mine.earned.usd }, ethPrice)
  const poolUsd = cycleId == null ? null : communityRewardPool(cycleId, PROJECT_CYCLE)?.usd
  const stats: Stat[] = []
  if (picks) {
    stats.push({
      key: 'picks',
      figure: count(picks),
      label: picks === 1 ? 'peer pick' : 'peer picks',
      note: newPicks > 0 ? `${count(newPicks)} new` : undefined,
      isNew: true,
    })
  }
  if (total > 0) {
    stats.push(
      thisQuarter > 0
        ? { key: 'work', figure: count(thisQuarter), label: 'shared this quarter' }
        : { key: 'work', figure: count(total), label: 'shared so far' }
    )
  }
  // Rankings run across quarters, so a share means nothing before the first entry.
  if (share && thisQuarter > 0) {
    const usd = poolUsd ? Math.round(share * poolUsd) : 0
    stats.push({
      key: 'share',
      figure: usd ? `~$${count(usd)}` : `${Math.max(Math.round(share * 100), 1)}%`,
      label: usd ? 'your reward so far' : 'of the rewards so far',
    })
  }
  if (earned) {
    const mooney = Math.round(mine.earned.mooney)
    stats.push({
      key: 'earned',
      // ETH is counted at today's price, so the total is only ever close.
      figure: ethPaid > 0 && ethPrice ? `~${earned}` : earned,
      label: 'earned in total',
      note: mooney > 0 ? `+ ${short(mooney)} MOONEY` : undefined,
    })
  }

  if (stats.length === 0 && !settledIn) return null

  return (
    <section className={d.panel} data-testid="dashboard-you" data-cta-location="dashboard-you">
      <h2 className={d.sectionTitle}>Your work</h2>
      {stats.length > 0 && (
        <dl className={d.stats}>
          {stats.map(({ key, figure, label, note, isNew }) => (
            <div key={key} className={d.stat} data-testid={`you-${key}`}>
              <dt>{label}</dt>
              <dd className={d.statFigure}>{figure}</dd>
              {note && <dd className={isNew ? d.statNew : undefined}>{note}</dd>}
            </div>
          ))}
        </dl>
      )}
      {total === 0 ? (
        <p className={d.postBody}>
          Share something you did for space. Peers&apos; picks and what you earn will show up here.
        </p>
      ) : (
        <p className={d.youLinks}>
          {profileHref && <Link href={profileHref}>See all your work</Link>}
          <Link href="/contributions">Leaderboard</Link>
        </p>
      )}
    </section>
  )
}
