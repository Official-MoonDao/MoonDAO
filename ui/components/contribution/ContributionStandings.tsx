import { PROJECT_CYCLE } from 'const/config'
import Link from 'next/link'
import { type ReactNode, useEffect, useState } from 'react'
import { cardTitle } from '@/lib/contributions/cardTitle'
import { MATCHUP_WINDOW_DAYS, MAX_AREAS_SHOWN, type Standing } from '@/lib/contributions/matchups'
import { cycleLabel } from '@/lib/contributions/onchain'
import { communityRewardPool, type CommunityRewardPool } from '@/lib/contributions/rewardPool'
import { pickRate, standingText } from '@/lib/contributions/standingText'
import type { StandingsResponse } from '@/pages/api/contributions/matchup-standings'
import DirectoryEmpty from '../directory/DirectoryEmpty'
import Segmented from '../directory/Segmented'
import ExpandRow from './ExpandRow'
import WorkLinks from './WorkLinks'
import directory from '../directory/Directory.module.css'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Contributions.module.css'

type View = 'people' | 'entries' | 'all'

const VIEWS: { value: View; label: string }[] = [
  { value: 'people', label: 'People' },
  { value: 'entries', label: 'Submissions' },
  { value: 'all', label: 'All time' },
]

const NOTES: Record<View, string> = {
  people:
    'The percentage is each person’s share of the pool so far. Their best submission counts in full, their second at half, their third at a third, and so on.',
  entries: 'The percentage is how often people picked it over the other submission.',
  all: 'Everything ever submitted, grouped by person.',
}

function RewardPool({ cycleId, pool }: { cycleId: number; pool: CommunityRewardPool }) {
  const mooney = Number(pool.mooney.toPrecision(3)).toLocaleString('en-US')
  return (
    <div className={styles.pool}>
      <h2>{cycleLabel(cycleId)} reward pool</h2>
      <p className={home.title}>
        {pool.usd != null && `$${pool.usd.toLocaleString('en-US')} and `}
        {mooney} vMOONEY
      </p>
      <p>
        10% of the quarter’s budget, paid in USDC and voting power. The Senate decides the final
        split.
      </p>
    </div>
  )
}

/** "about $310 and 24,000 vMOONEY", rounded because it moves with every pick. */
function estimate(share: number, pool: CommunityRewardPool | null): string | null {
  if (!pool || share <= 0) return null
  const mooney = Number((share * pool.mooney).toPrecision(2)).toLocaleString('en-US')
  const usd =
    pool.usd == null ? '' : `$${Math.round(share * pool.usd).toLocaleString('en-US')} and `
  return `${usd}${mooney} vMOONEY`
}

function People({ data, pool }: { data: StandingsResponse; pool: CommunityRewardPool | null }) {
  const byId = new Map(data.standings.map((standing) => [standing.card.id, standing]))

  return (
    <ol className={styles.list}>
      {data.contributors.map(({ key, author, share, entryIds }, index) => {
        const entries = entryIds
          .map((id) => byId.get(id))
          .filter((standing): standing is Standing => !!standing)
        const count = `${entries.length} ${entries.length === 1 ? 'submission' : 'submissions'}`
        const amount = share ? estimate(share, pool) : null
        return (
          <ExpandRow
            key={key}
            rank={index + 1}
            title={author.name}
            note={
              share === null
                ? `${count}. Needs more votes`
                : share > 0
                ? count
                : `${count}. Below the cutoff`
            }
            value={share === null ? undefined : `${(share * 100).toFixed(share > 0 ? 1 : 0)}%`}
            person={author}
          >
            {amount && (
              <p className={styles.estimate}>
                On course for about {amount}, if the Senate approves.
              </p>
            )}
            <ol className={styles.entries}>
              {entries.map((standing) => {
                const rate = pickRate(standing)
                return (
                  <li key={standing.card.id}>
                    <h3>{cardTitle(standing.card)}</h3>
                    <p>
                      {rate && `Picked ${rate} of the time. `}
                      {standingText(standing, data)}
                    </p>
                    <WorkLinks links={standing.card.links} />
                  </li>
                )
              })}
            </ol>
            {author.profileUrl && (
              <p className={styles.profile}>
                <Link href={author.profileUrl}>See {author.name}’s profile</Link>
              </p>
            )}
          </ExpandRow>
        )
      })}
    </ol>
  )
}

function Submissions({ data }: { data: StandingsResponse }) {
  return (
    <ol className={styles.list}>
      {data.standings.map((standing, index) => {
        const { id, areas, description, links } = standing.card
        return (
          <ExpandRow
            key={id}
            rank={index + 1}
            title={cardTitle(standing.card)}
            note={standingText(standing, data)}
            value={pickRate(standing)}
          >
            <div className={styles.entry}>
              {areas.length > 0 && <small>{areas.slice(0, MAX_AREAS_SHOWN).join(' · ')}</small>}
              <p>{description}</p>
              <WorkLinks links={links} />
            </div>
          </ExpandRow>
        )
      })}
    </ol>
  )
}

/** What the picks add up to. `all` is the full list of submissions, shown from its own tab. */
export default function ContributionStandings({ all }: { all: ReactNode }) {
  const [data, setData] = useState<StandingsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [view, setView] = useState<View>('people')

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    fetch('/api/contributions/matchup-standings')
      .then((res) => {
        if (!res.ok) throw new Error(`Standings returned ${res.status}`)
        return res.json() as Promise<StandingsResponse>
      })
      .then((next) => {
        if (!cancelled) setData(next)
      })
      .catch((err) => {
        console.warn('[ContributionStandings] could not load standings', err)
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const cycleId = data?.cycleId ?? null
  const pool = cycleId === null ? null : communityRewardPool(cycleId, PROJECT_CYCLE)

  return (
    <section id="standings" className={styles.standings}>
      {cycleId !== null && pool && <RewardPool cycleId={cycleId} pool={pool} />}
      <h2 className={home.title}>
        {view === 'all' ? 'Every submission' : `Standings for the last ${MATCHUP_WINDOW_DAYS} days`}
      </h2>
      <p className={styles.note}>
        {NOTES[view]}
        {view !== 'all' && !!data?.totalPicks && (
          <> {data.totalPicks.toLocaleString('en-US')} comparisons so far.</>
        )}
      </p>
      <div className={directory.controls}>
        <Segmented
          label="Show"
          options={VIEWS}
          value={view}
          onChange={setView}
          className={styles.views}
        />
      </div>
      {/* Stays mounted so the list loads once and the page can count from it. */}
      <div hidden={view !== 'all'}>{all}</div>
      {view === 'all' ? null : failed ? (
        <DirectoryEmpty
          message="The standings didn't load."
          action={{ label: 'Try again', onClick: () => setAttempt((n) => n + 1) }}
        />
      ) : !data ? (
        <p role="status">Loading…</p>
      ) : data.standings.length === 0 ? (
        <DirectoryEmpty
          message={`Nobody has submitted anything in the last ${MATCHUP_WINDOW_DAYS} days.`}
        />
      ) : view === 'people' ? (
        <People data={data} pool={pool} />
      ) : (
        <Submissions data={data} />
      )}
    </section>
  )
}
