import useSWR from 'swr'
import { useProjectTitles } from '@/lib/project/useProjectTitles'
import { formatMooney, formatReward, formatVoteClose, plural } from '@/lib/project/voteAmounts'
import type { RetroactiveOutcome } from '@/lib/proposals/computeRetroactiveOutcome'
import fetcher from '@/lib/swr/fetcher'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from '@/components/project/ProjectVote.module.css'
import VoteResult from '@/components/project/VoteResult'

/**
 * How a quarter's rewards were shared, on /projects. Shows nothing while it loads (counting can
 * take 30 seconds), when it fails, and when there is nothing to count.
 */
export default function RetroactiveResults({ quarter, year }: { quarter: number; year: number }) {
  // Results only change with new votes. The endpoint is cached for 60 seconds too.
  const { data, error, isLoading } = useSWR<{ outcome: RetroactiveOutcome | null }>(
    `/api/proposals/retro-results?quarter=${quarter}&year=${year}`,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000, errorRetryCount: 1 }
  )

  const titles = useProjectTitles(
    (data?.outcome?.results ?? []).map((r) => ({ ...r, id: r.projectId }))
  )

  if (isLoading || error) return null
  const outcome = data?.outcome
  if (!outcome || !outcome.results?.length) return null

  const { pool } = outcome
  const amounts = (primary: number, mooney: number) =>
    [primary > 0 && formatReward(primary, pool.primaryAsset), mooney > 0 && formatMooney(mooney)]
      .filter(Boolean)
      .join(' and ') || 'nothing'

  return (
    <section className={styles.results}>
      <h2 className={home.title}>{`Q${outcome.quarter} ${outcome.year} rewards`}</h2>
      <p className={styles.text}>
        {`${plural(
          outcome.voterCount,
          'person',
          'people'
        )} voted, ${outcome.citizenVoterCount.toLocaleString(
          'en-US'
        )} of them citizens. The vote closed on ${formatVoteClose(
          outcome.voteCloseTimestamp
        )}. The projects shared ${amounts(pool.primaryAmount, pool.mooneyAmount)}.`}
        {(pool.communityCirclePrimary > 0 || pool.communityCircleMooney > 0) &&
          ` Another ${amounts(
            pool.communityCirclePrimary,
            pool.communityCircleMooney
          )} was set aside for the community circle.`}
      </p>
      <ol className={styles.ranked}>
        {outcome.results.map((r) => (
          <VoteResult
            key={r.projectId}
            rank={r.rank}
            name={titles[r.projectId] ?? r.name}
            MDP={r.MDP}
            percentage={r.percentage}
            detail={`Gets ${amounts(r.primaryShare, r.mooneyShare)}`}
            outcome="of the pool"
          />
        ))}
      </ol>
      <p className={styles.text}>
        <CitizenButton
          href={`/projects/retro-audit?quarter=${outcome.quarter}&year=${outcome.year}`}
          variant="link"
        >
          See how each vote was counted
        </CitizenButton>
      </p>
    </section>
  )
}
