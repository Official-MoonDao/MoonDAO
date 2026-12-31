import useSWR from 'swr'
import { useProjectTitles } from '@/lib/project/useProjectTitles'
import { formatUsd, formatVoteClose, plural } from '@/lib/project/voteAmounts'
import type { MemberVoteOutcome } from '@/lib/proposals/computeMemberVoteOutcome'
import fetcher from '@/lib/swr/fetcher'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from '@/components/project/ProjectVote.module.css'
import VoteResult, { Verdict } from '@/components/project/VoteResult'

/**
 * How a member vote ended, on /projects. Shows nothing while it loads (counting can take 20
 * seconds), when it fails, and when nobody has voted that quarter.
 */
export default function MemberVoteResults({ quarter, year }: { quarter: number; year: number }) {
  // Results only change when the vote is counted again. The endpoint is cached for 60 seconds too.
  const { data, error, isLoading } = useSWR<{ outcome: MemberVoteOutcome | null }>(
    `/api/proposals/vote-results?quarter=${quarter}&year=${year}`,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000, errorRetryCount: 1 }
  )

  const titles = useProjectTitles(
    (data?.outcome?.results ?? []).map((r) => ({ ...r, id: r.projectId }))
  )

  if (isLoading || error) return null
  const outcome = data?.outcome
  if (!outcome || !outcome.results?.length) return null

  const approved = outcome.results.filter((r) => r.approved)
  const granted = approved.reduce((sum, r) => sum + (r.grant || r.budget || 0), 0)

  return (
    <section className={styles.results}>
      <h2 className={home.title}>{`Q${outcome.quarter} ${outcome.year} results`}</h2>
      <p className={styles.text}>
        {`${plural(
          outcome.voterCount,
          'person',
          'people'
        )} voted, and the vote closed on ${formatVoteClose(outcome.voteCloseTimestamp)}. ${
          approved.length
        } of ${plural(outcome.results.length, 'project')} got funded, with ${formatUsd(
          granted
        )} of the ${formatUsd(outcome.quarterBudgetUsd)} budget.`}
      </p>
      <ol className={styles.ranked}>
        {outcome.results.map((r) => (
          <VoteResult
            key={r.projectId}
            rank={r.rank}
            name={titles[r.projectId] ?? r.name}
            MDP={r.MDP}
            percentage={r.percentage}
            detail={
              r.approved && r.grant != null && r.grant !== r.budget
                ? `Granted ${formatUsd(r.grant)} of the ${formatUsd(r.budget)} it asked for`
                : `Asked for ${formatUsd(r.budget)}`
            }
            outcome={<Verdict passed={r.approved} />}
          />
        ))}
      </ol>
      <p className={styles.text}>
        <CitizenButton
          href={`/projects/audit?quarter=${outcome.quarter}&year=${outcome.year}`}
          variant="link"
        >
          See how each vote was counted
        </CitizenButton>
      </p>
    </section>
  )
}
