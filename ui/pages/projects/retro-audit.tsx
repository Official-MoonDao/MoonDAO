/**
 * Public Retroactive Rewards audit page (`/projects/retro-audit`).
 *
 * Lets anyone check how a quarter's rewards were shared without rerunning the tally. Mirrors
 * `/projects/audit` (the member vote), with the numbers from `/api/proposals/retro-audit`.
 *
 * Defaults to the quarter before the live cycle, whose finished projects get the next rewards.
 * `?quarter=` and `?year=` pick another one.
 */
import Link from 'next/link'
import { useState } from 'react'
import { useProjectTitles } from '@/lib/project/useProjectTitles'
import {
  formatMooney,
  formatNumber,
  formatReward,
  formatVoteClose,
  plural,
} from '@/lib/project/voteAmounts'
import {
  FIRST_REWARDS_VOTE,
  hasMemberVoteAudit,
  hasRecordedPool,
  quarterLabel,
} from '@/lib/project/voteAudits'
import { getRetroCohort } from '@/lib/projectCycle/cycleQuarters'
import type {
  RetroactiveAudit,
  RetroactiveOutcome,
} from '@/lib/proposals/computeRetroactiveOutcome'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from '@/components/project/ProjectVote.module.css'
import {
  AllVoters,
  ProjectVotes,
  VoteAuditPage,
  useVoteAudit,
} from '@/components/project/VoteAudit'
import VoteResult from '@/components/project/VoteResult'

type AuditResponse = { outcome: (RetroactiveOutcome & { audit?: RetroactiveAudit }) | null }

export default function ProjectsRetroAuditPage() {
  const newest = getRetroCohort()
  const { cycle, data, ...state } = useVoteAudit<AuditResponse>(
    '/api/proposals/retro-audit',
    newest
  )
  const outcome = data?.outcome
  const label = quarterLabel(cycle)

  return (
    <VoteAuditPage
      id="retro-audit-container"
      title="Rewards audit"
      description="Who voted on MoonDAO's project rewards each quarter, and how the rewards were shared."
      intro="Check who voted on the rewards for finished projects, and how their votes add up."
      cycle={cycle}
      oldest={FIRST_REWARDS_VOTE}
      newest={newest}
      other={
        hasMemberVoteAudit(cycle)
          ? {
              label: `${label} project vote audit`,
              href: `/projects/audit?quarter=${cycle.quarter}&year=${cycle.year}`,
            }
          : undefined
      }
      {...state}
      message={outcome?.audit ? undefined : `There are no votes to show for ${label}.`}
      steps={[
        'Your voting power is the square root of your vMOONEY on every network, at the moment the vote closes.',
        "People can't vote for a project they worked on. Their share for it is replaced by the average of what everyone else gave it.",
        'Each vote is then scaled back to 100%. A project you left out counts as 0%.',
        "Every project gets its share of the rewards from citizens' votes.",
      ]}
    >
      {outcome?.audit && <Audit key={label} outcome={outcome} audit={outcome.audit} />}
    </VoteAuditPage>
  )
}

function Audit({ outcome, audit }: { outcome: RetroactiveOutcome; audit: RetroactiveAudit }) {
  // One at a time: a page of open lists is hard to find your way in.
  const [openId, setOpenId] = useState<string | null>(null)
  const { pool, totalCitizenPower } = outcome
  const poolKnown = hasRecordedPool(outcome)
  const titles = useProjectTitles(outcome.results.map((r) => ({ ...r, id: r.projectId })))
  const power = new Map(audit.voters.map((voter) => [voter.address, voter.power]))
  const citizens = audit.voters.filter((voter) => voter.isCitizen).length

  return (
    <>
      <section>
        <div className={styles.round}>
          <div>
            <h2 className={home.title}>{`${quarterLabel(outcome)} rewards`}</h2>
            <p>
              {`The vote closed on ${formatVoteClose(outcome.voteCloseTimestamp)}. ${
                poolKnown
                  ? `On top of what the projects shared, ${formatReward(
                      pool.communityCirclePrimary,
                      pool.primaryAsset
                    )} and ${formatMooney(
                      pool.communityCircleMooney
                    )} was set aside for the community circle. `
                  : 'What this quarter paid out is not on record here. '
              }Open a project to see who voted for it.`}
            </p>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>Voters</dt>
              <dd>
                {audit.voters.length}
                {citizens < audit.voters.length && <span> ({citizens} citizens)</span>}
              </dd>
            </div>
            <div>
              <dt>{citizens < audit.voters.length ? "Citizens' power" : 'Voting power'}</dt>
              <dd>{formatNumber(totalCitizenPower)}</dd>
            </div>
            {poolKnown && (
              <div>
                <dt>Shared by the projects</dt>
                <dd>
                  {formatReward(pool.primaryAmount, pool.primaryAsset)}{' '}
                  <span>and {formatMooney(pool.mooneyAmount)}</span>
                </dd>
              </div>
            )}
          </dl>
        </div>

        <ol className={styles.ranked}>
          {outcome.results.map((r) => {
            const votes = audit.contributions[r.projectId] || []
            const contributors = audit.projectIdToContributors[r.projectId] || []
            return (
              <VoteResult
                key={r.projectId}
                rank={r.rank}
                name={titles[r.projectId] ?? r.name}
                MDP={r.MDP}
                percentage={r.percentage}
                detail={`${
                  poolKnown
                    ? `Gets ${formatReward(r.primaryShare, pool.primaryAsset)} and ${formatMooney(
                        r.mooneyShare
                      )}. `
                    : ''
                }${plural(votes.length, 'vote')}`}
                outcome={poolKnown ? 'of the pool' : 'of the votes'}
                isOpen={openId === r.projectId}
                onToggle={() => setOpenId(openId === r.projectId ? null : r.projectId)}
              >
                <ProjectVotes
                  name={titles[r.projectId] ?? r.name}
                  support={votes.map((vote) => ({
                    address: vote.voterAddress,
                    tag: vote.isContributor ? 'Contributor' : undefined,
                    power: power.get(vote.voterAddress) ?? 0,
                    gave: vote.rawPct,
                    counted: vote.normalizedPct || 0,
                  }))}
                  totalPower={totalCitizenPower}
                  totalLabel="all the citizens' voting power that took part"
                  percentage={r.percentage}
                  links={
                    <>
                      {r.MDP != null && r.MDP !== '' && (
                        <Link href={`/project/${r.MDP}`}>Project page</Link>
                      )}
                      {contributors.length > 0 && (
                        <span>{plural(contributors.length, 'person', 'people')} worked on it</span>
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
        columns={['Voter', 'vMOONEY', 'Power', 'Projects']}
        rows={audit.voters.map((voter) => ({
          address: voter.address,
          tag: voter.isCitizen ? undefined : 'Not a citizen',
          cells: [
            formatNumber(voter.vMOONEY),
            formatNumber(voter.power, 1),
            String(Object.values(voter.rawDistribution).filter((n) => Number(n) > 0).length),
          ],
        }))}
      />
    </>
  )
}
