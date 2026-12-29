import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Mission.module.css'

type MissionFlyWithFrankExplainerProps = {
  /** Total $OVERVIEW backing the candidate currently sitting in 25th place
   *  on the leaderboard. `null` (or `<= 0`) means there are fewer than 25
   *  ranked candidates yet, so any positive backing qualifies. */
  top25Threshold: number | null
  /** Total citizens currently on the leaderboard. Drives accurate empty-
   *  state copy when the top 25 isn't filled yet — without it we can't
   *  distinguish "genuinely <25 ranked" from "fetch came back partial",
   *  so we'd risk falsely claiming "fewer than 25 citizens are ranked". */
  rankedCount?: number
}

const STEPS: {
  title: string
  description: string
  href?: string
  cta?: string
}[] = [
  {
    title: 'Contribute to the campaign',
    description: 'Every contribution earns $OVERVIEW, your voting power for who flies with Frank.',
  },
  {
    title: 'Become a citizen',
    description:
      'A contribution of $100 or more includes one sponsored year of citizenship. You can also buy the yearly passport on Join. An active Citizen NFT is required to be backed.',
    href: '/join',
    cta: 'Become a citizen',
  },
  {
    title: 'Back a citizen\u2019s candidacy',
    description: 'Pledge your $OVERVIEW to the citizen you want to send to space.',
  },
]

function formatThreshold(amount: number): string {
  return amount.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

/**
 * What it takes to put a citizen on the "Fly with Frank" leaderboard, with the
 * live $OVERVIEW backing needed to reach the top 25.
 */
export default function MissionFlyWithFrankExplainer({
  top25Threshold,
  rankedCount,
}: MissionFlyWithFrankExplainerProps) {
  const leaderboardHref = '/frank?tab=leaderboard'

  const hasThreshold =
    top25Threshold != null && Number.isFinite(top25Threshold) && top25Threshold > 0
  // Three "no threshold" cases we need to distinguish so we never lie:
  //   1. Genuinely <25 ranked AND we know it (rankedCount provided & <25)
  //   2. Fetch returned 0/undefined entries (we can't claim anything)
  //   3. Top 25 IS filled but threshold is 0 (effectively the same as #1
  //      from the contributor's POV: any backing qualifies)
  // A `rankedCount` of 0 almost always means the leaderboard fetch failed
  // for the Overview Mission (it has had real backers from launch), so we
  // don't trust it as a "genuinely empty leaderboard" signal — fall through
  // to the neutral "Live" copy in that case.
  const knowsCount = typeof rankedCount === 'number' && rankedCount > 0
  const top25Full = knowsCount && (rankedCount as number) >= 25

  // Step 3 routes to the leaderboard so users can pledge immediately. We
  // can't bake this into the static STEPS array because it depends on the
  // mission ID prop.
  const steps = STEPS.map((step, index) =>
    index === 2 ? { ...step, href: leaderboardHref, cta: 'Back a candidate' } : step
  )

  return (
    <section
      data-testid="mission-fly-with-frank-explainer"
      className={styles.section}
      aria-label="How to fly with Frank"
    >
      <h2 className={`${home.title} ${styles.sectionTitle}`}>How to fly with Frank</h2>

      <ol className={styles.rows}>
        {steps.map((step, index) => (
          <li key={step.title} className={`${styles.row} ${styles.numbered}`}>
            <span className={styles.rowKey}>{index + 1}</span>
            <div>
              <h3 className={styles.rowTitle}>{step.title}</h3>
              <p className={styles.rowText}>{step.description}</p>
              {step.href && step.cta && (
                <CitizenButton href={step.href} variant="link">
                  {step.cta}
                </CitizenButton>
              )}
            </div>
          </li>
        ))}
      </ol>

      <p className={styles.note}>
        {hasThreshold ? (
          <>
            <strong>
              It takes more than {formatThreshold(top25Threshold as number)} $OVERVIEW to reach the
              top 25.
            </strong>{' '}
            {knowsCount && `${rankedCount} citizens are ranked. `}
            The top 25 advance to Round 2.
          </>
        ) : top25Full || !knowsCount ? (
          // The count or the cutoff didn't load, so say where to look instead of guessing.
          'The top 25 advance to Round 2. The leaderboard shows the backing it takes to get in.'
        ) : (
          <>
            <strong>{rankedCount} of 25 places are filled.</strong> Any $OVERVIEW backing puts your
            candidate in the top 25 for now.
          </>
        )}
      </p>
    </section>
  )
}
