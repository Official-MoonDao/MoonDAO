// The member vote on a governance proposal, beside its text.
//
//   'voting':   the Vote button and who has voted so far.
//   'closed':   the result, then every voter with their choice and voting power.
//   'inactive': the Senate hasn't let it through yet.
//
// A voter's voting power is the square root of their vMOONEY when voting closed.
// `pages/project/[tokenId].tsx` reads it on the server.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ProposalStatus } from '@/lib/nance/useProposalStatus'
import { LockedTally } from '@/lib/project/proposalText'
import { Project } from '@/lib/project/useProjectData'
import {
  computeMemberProposalTally,
  MEMBER_VOTE_SUPER_MAJORITY,
} from '@/lib/proposals/computeMemberProposalTally'
import { voteChoice, type VoteChoice } from '@/lib/proposals/voteChoice'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { AddressLink } from '@/components/nance/AddressLink'
import NewVoteButton from '@/components/nance/NewVoteButton'
import styles from './VoteCard.module.css'

// How many voters show before "Show all". `VoteCard.module.css` hides the rest.
const SHORT = 3
const SHORT_WIDE = 8

const MARK: Record<VoteChoice, string> = {
  For: styles.for,
  Against: styles.against,
  Abstained: styles.abstain,
}

const whole = (power: number) => Math.round(power).toLocaleString('en-US')

const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

export type MemberVoteSidebarProps = {
  project: Project
  votes: any[]
  /** Voters who are Citizens, by lowercase address. */
  voterNames?: Record<string, { id: string | number; name: string }>
  addressToVotingPower: { [address: string]: number }
  proposalStatus: ProposalStatus
  mode: 'voting' | 'closed' | 'inactive'
  /** The result the server stored when voting closed. Wins over adding the votes up again. */
  lockedTally?: LockedTally | null
  snapshotMeta?: {
    source: 'snapshot' | 'live'
    voteCloseTimestamp: number
  } | null
  /** For the operators' buttons. The page decides when they show. */
  footer?: React.ReactNode
}

export default function MemberVoteSidebar({
  project,
  votes,
  voterNames = {},
  addressToVotingPower,
  proposalStatus,
  mode,
  lockedTally,
  snapshotMeta,
  footer,
}: MemberVoteSidebarProps) {
  const [showAll, setShowAll] = useState(false)

  const voters = useMemo(
    () =>
      (votes ?? [])
        .map((vote) => {
          const address = String(vote.address || '')
          const lower = address.toLowerCase()
          return {
            address,
            power: addressToVotingPower?.[address] ?? addressToVotingPower?.[lower] ?? 0,
            choice: voteChoice(vote.vote ?? vote.distribution),
            citizen: voterNames[lower],
          }
        })
        .sort((a, b) => b.power - a.power),
    [votes, addressToVotingPower, voterNames]
  )

  // Voting power that didn't load arrives as zeros. A vote everyone cast with nothing
  // would read as "0%, failed", so then there is no result to show.
  const counted = useMemo(
    () => computeMemberProposalTally(votes, addressToVotingPower ?? {}),
    [votes, addressToVotingPower]
  )
  const powerKnown = counted.totalParticipationVP > 0
  const tally = lockedTally ?? (powerKnown ? counted : null)

  // Who has voted is fine to show while voting is open. What they chose is not: it
  // would tell late voters which side is ahead.
  const closed = mode === 'closed'
  const forShare = tally?.forPctOfDecided ?? 0
  const closedOn = snapshotMeta?.voteCloseTimestamp ? day(snapshotMeta.voteCloseTimestamp) : null

  return (
    <section className={styles.card} aria-labelledby="member-vote">
      <div className={styles.head}>
        <h2 id="member-vote" className={home.title}>
          Member vote
        </h2>
        {closed && voters.length > 0 && tally && (
          <p className={styles.outcome}>{tally.passed ? 'Passed' : 'Did not pass'}</p>
        )}
        {mode === 'voting' && <p className={styles.outcome}>Open now</p>}
      </div>

      {closed && voters.length > 0 && tally && (
        <>
          <p className={styles.big}>
            {forShare.toFixed(1)}% <span>for</span>
          </p>
          <div className={styles.bar} aria-hidden>
            <span className={styles.for} style={{ flexBasis: `${forShare}%` }} />
            <span className={styles.against} style={{ flexBasis: `${100 - forShare}%` }} />
            <span className={styles.notch} style={{ left: `${MEMBER_VOTE_SUPER_MAJORITY}%` }} />
          </div>
          <ul className={styles.counts} aria-label="Voting power">
            {(
              [
                ['For', tally.forVP],
                ['Against', tally.againstVP],
                ['Abstained', tally.abstainVP],
              ] as [VoteChoice, number][]
            )
              .filter(([choice, power]) => choice !== 'Abstained' || power > 0)
              .map(([choice, power]) => (
                <li key={choice}>
                  <span className={`${styles.dot} ${MARK[choice]}`} aria-hidden />
                  <span>{choice}</span>
                  <b>{whole(power)}</b>
                </li>
              ))}
          </ul>
          <p className={styles.note}>
            Counted in voting power. {MEMBER_VOTE_SUPER_MAJORITY}% has to be for it to pass.
            {tally.abstainVP > 0 && ' Abstaining counts for neither side.'}
            {closedOn && ` Voting closed ${closedOn}.`}
            {!lockedTally &&
              snapshotMeta?.source === 'live' &&
              ' The final count is still being saved, so these numbers can move a little.'}
          </p>
        </>
      )}

      {closed && voters.length > 0 && !tally && (
        <p className={styles.note} role="status">
          The voting power didn&apos;t load, so the result can&apos;t be shown. Refresh the page to
          try again.
        </p>
      )}

      {mode === 'voting' && (
        <div className={styles.action}>
          <NewVoteButton proposalStatus={proposalStatus} votes={votes} project={project} />
          <p className={styles.note}>The result shows when voting closes.</p>
        </div>
      )}

      {voters.length === 0 ? (
        <p className={styles.note}>
          {mode === 'inactive'
            ? 'Opens if the Senate approves it.'
            : mode === 'voting'
            ? 'No one has voted yet.'
            : "The members didn't vote on this."}
        </p>
      ) : (
        <>
          <h3 className={styles.sub}>
            {voters.length === 1 ? '1 voter' : `${voters.length} voters`}
          </h3>
          <ul className={styles.voters} data-short={showAll ? undefined : ''}>
            {voters.map((voter) => (
              <li key={voter.address}>
                {voter.citizen ? (
                  <Link
                    href={`/citizen/${generatePrettyLinkWithId(
                      voter.citizen.name,
                      String(voter.citizen.id)
                    )}`}
                    className={styles.voter}
                  >
                    {voter.citizen.name}
                  </Link>
                ) : (
                  <span className={styles.voter}>
                    <AddressLink address={voter.address} />
                  </span>
                )}
                {closed && voter.choice && (
                  <span className={styles.choice}>
                    <span className={`${styles.dot} ${MARK[voter.choice]}`} aria-hidden />
                    {voter.choice}
                  </span>
                )}
                {powerKnown && <span className={styles.power}>{whole(voter.power)}</span>}
              </li>
            ))}
          </ul>
          {!showAll && voters.length > SHORT && (
            <button
              type="button"
              className={`${styles.more} ${voters.length > SHORT_WIDE ? '' : 'lg:hidden'}`}
              onClick={() => setShowAll(true)}
            >
              Show all {voters.length}
            </button>
          )}
        </>
      )}

      <details className={styles.how}>
        <summary>How voting power works</summary>
        <p>
          Your voting power is the square root of your vMOONEY when voting closes. You get vMOONEY
          by locking MOONEY: more tokens and a longer lock give you more, up to 4 years.
        </p>
      </details>

      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  )
}
