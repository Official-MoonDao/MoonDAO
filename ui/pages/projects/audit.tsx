/**
 * Public Member Vote audit page (`/projects/audit`).
 *
 * Lets anyone check a quarter's member vote without rerunning the tally: who voted, with how much
 * voting power, and how that adds up to each project's result. The numbers come from
 * `/api/proposals/vote-audit`, which stays sealed while the vote is open.
 *
 * Defaults to the live cycle (`PROJECT_CYCLE`). `?quarter=` and `?year=` pick another one.
 */
import Link from 'next/link'
import { useState } from 'react'
import { useProjectTitles } from '@/lib/project/useProjectTitles'
import { formatNumber, formatUsd, formatVoteClose, plural } from '@/lib/project/voteAmounts'
import { FIRST_MEMBER_VOTE, isFrom, quarterLabel } from '@/lib/project/voteAudits'
import { getProposalCycle, getRetroCohort } from '@/lib/projectCycle/cycleQuarters'
import type { MemberVoteAudit, MemberVoteOutcome } from '@/lib/proposals/computeMemberVoteOutcome'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from '@/components/project/ProjectVote.module.css'
import {
  Address,
  AllVoters,
  ProjectVotes,
  VoteAuditPage,
  useVoteAudit,
} from '@/components/project/VoteAudit'
import VoteResult, { Verdict } from '@/components/project/VoteResult'

type AuditResponse = {
  outcome: (MemberVoteOutcome & { audit?: MemberVoteAudit }) | null
  sealed?: boolean
}

export default function ProjectsAuditPage() {
  const newest = getProposalCycle()
  const { cycle, data, ...state } = useVoteAudit<AuditResponse>('/api/proposals/vote-audit', newest)
  const outcome = data?.outcome
  const label = quarterLabel(cycle)

  return (
    <VoteAuditPage
      id="vote-audit-container"
      title="Project vote audit"
      description="Who voted on MoonDAO's projects each quarter, and how their votes were counted."
      intro="Check who voted on which projects to fund, and how their votes add up."
      cycle={cycle}
      oldest={FIRST_MEMBER_VOTE}
      newest={newest}
      other={
        isFrom(cycle, getRetroCohort())
          ? {
              label: `${label} rewards audit`,
              href: `/projects/retro-audit?quarter=${cycle.quarter}&year=${cycle.year}`,
            }
          : undefined
      }
      {...state}
      messageId={data?.sealed ? 'member-vote-audit-sealed' : undefined}
      message={
        data?.sealed
          ? `The ${label} vote is still open. Who voted for what stays hidden until it closes.`
          : !outcome?.audit
          ? `There are no votes to show for ${label}.`
          : undefined
      }
      steps={[
        'Your voting power is the square root of your vMOONEY on every network, at the moment the vote closes.',
        "Authors can't vote for their own project. Their share for it is replaced by the average of what everyone else gave it. From Q4 2026 on, the same goes for everyone on the project's team.",
        'Each vote is then scaled back to 100%. A project you left out counts as 0%.',
        'The projects are ranked by their share of all the voting power that took part.',
      ]}
    >
      {outcome?.audit && <Audit key={label} outcome={outcome} audit={outcome.audit} />}
    </VoteAuditPage>
  )
}

function Audit({ outcome, audit }: { outcome: MemberVoteOutcome; audit: MemberVoteAudit }) {
  // One at a time: a page of open lists is hard to find your way in.
  const [openId, setOpenId] = useState<string | null>(null)
  const titles = useProjectTitles(outcome.results.map((r) => ({ ...r, id: r.projectId })))
  const power = new Map(audit.voters.map((voter) => [voter.address, voter.power]))
  const totalPower = audit.voters.reduce((sum, voter) => sum + voter.power, 0)
  const approved = outcome.results.filter((r) => r.approved)
  const granted = approved.reduce((sum, r) => sum + (r.grant || r.budget || 0), 0)

  return (
    <>
      <section>
        <div className={styles.round}>
          <div>
            <h2 className={home.title}>{`${quarterLabel(outcome)} results`}</h2>
            <p>
              {`The vote closed on ${formatVoteClose(
                outcome.voteCloseTimestamp
              )}. Open a project to see who voted for it.`}
            </p>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>Voters</dt>
              <dd>{audit.voters.length}</dd>
            </div>
            <div>
              <dt>Voting power</dt>
              <dd>{formatNumber(totalPower)}</dd>
            </div>
            <div>
              <dt>Approved</dt>
              <dd>
                {approved.length} <span>of {outcome.results.length}</span>
              </dd>
            </div>
            <div>
              <dt>Granted</dt>
              <dd>
                {formatUsd(granted)} <span>of {formatUsd(outcome.quarterBudgetUsd)}</span>
              </dd>
            </div>
          </dl>
        </div>

        <ol className={styles.ranked}>
          {outcome.results.map((r) => {
            const votes = audit.contributions[r.projectId] || []
            const author = audit.projectIdToAuthor[r.projectId]
            return (
              <VoteResult
                key={r.projectId}
                rank={r.rank}
                name={titles[r.projectId] ?? r.name}
                MDP={r.MDP}
                percentage={r.percentage}
                detail={`${
                  r.approved && r.grant != null && r.grant !== r.budget
                    ? `Granted ${formatUsd(r.grant)} of the ${formatUsd(r.budget)} it asked for`
                    : `Asked for ${formatUsd(r.budget)}`
                }. ${plural(votes.length, 'vote')}`}
                outcome={<Verdict passed={r.approved} />}
                isOpen={openId === r.projectId}
                onToggle={() => setOpenId(openId === r.projectId ? null : r.projectId)}
              >
                <ProjectVotes
                  name={titles[r.projectId] ?? r.name}
                  support={votes.map((vote) => ({
                    address: vote.voterAddress,
                    tag: vote.isAuthor ? 'Author' : vote.isTeamMember ? 'Team' : undefined,
                    power: power.get(vote.voterAddress) ?? 0,
                    gave: vote.rawPct,
                    counted: vote.normalizedPct || 0,
                  }))}
                  totalPower={totalPower}
                  totalLabel="all the voting power that took part"
                  percentage={r.percentage}
                  links={
                    <>
                      {r.MDP != null && r.MDP !== '' && (
                        <Link href={`/project/${r.MDP}`}>Project page</Link>
                      )}
                      {author && (
                        <span>
                          Written by <Address address={author} />
                        </span>
                      )}
                    </>
                  }
                />
              </VoteResult>
            )
          })}
        </ol>
      </section>

      <AllVoters
        columns={['Voter', 'vMOONEY', 'Power', 'Share', 'Projects']}
        rows={audit.voters.map((voter) => ({
          address: voter.address,
          cells: [
            formatNumber(voter.vMOONEY),
            formatNumber(voter.power, 1),
            `${formatNumber(totalPower > 0 ? (voter.power / totalPower) * 100 : 0, 2)}%`,
            String(Object.values(voter.rawDistribution).filter((n) => Number(n) > 0).length),
          ],
        }))}
      />
    </>
  )
}
