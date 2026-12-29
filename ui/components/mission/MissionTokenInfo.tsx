import { ZERO_ADDRESS } from 'const/config'
import home from '@/components/home/citizen/CitizenHome.module.css'
import VestingWithdraw from './VestingWithdraw'
import styles from './Mission.module.css'

const SHARES = [
  { share: '50%', text: 'Goes to contributors when they fund the mission.' },
  {
    share: '30%',
    text: 'Held by the mission team. Locked for 1 year, then released over 3 years.',
  },
  {
    share: '17.5%',
    text: 'Held by the MoonDAO treasury. Locked for 1 year, then released over 3 years.',
  },
  { share: '2.5%', text: 'Locked for good in a public trading pool, so the token can be traded.' },
]

/** Mirrors Vesting.sol: nothing for a year, a quarter at once, then a steady climb to year four. */
function ReleaseChart() {
  return (
    <figure className={styles.release}>
      <div className={styles.releasePlot} aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className={styles.releaseGrid} d="M0 0H100M0 75H100M0 100H100" />
          <path className={styles.releaseLine} d="M0 100H25V75L100 0" />
        </svg>
        <span style={{ top: 0 }}>100%</span>
        <span style={{ top: '75%' }}>25%</span>
        <span style={{ top: '100%' }}>0%</span>
      </div>
      <p className={styles.releaseYears} aria-hidden>
        <span>Start</span>
        <span>Year 1</span>
        <span>Year 4</span>
      </p>
      <figcaption className={styles.note}>
        Nothing is released in the first year. A quarter is released at the end of it, and the rest
        a little at a time until the end of year 4.
      </figcaption>
    </figure>
  )
}

const isMainnet = process.env.NEXT_PUBLIC_CHAIN === 'mainnet'

export default function MissionTokenInfo({ mission, token }: { mission: any; token: any }) {
  const hasToken = !!token?.tokenAddress && token.tokenAddress !== ZERO_ADDRESS
  const hasProject = mission?.projectId != null && mission?.projectId !== ''

  return (
    <>
      <section className={styles.section}>
        <h2 className={`${home.title} ${styles.sectionTitle}`}>Who gets the tokens</h2>
        <dl className={styles.rows}>
          {SHARES.map(({ share, text }) => (
            <div key={share} className={styles.row}>
              <dt className={styles.rowKey}>{share}</dt>
              <dd className={`${styles.rowText} m-0`}>{text}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.note}>
          A missed goal does not automatically trigger a refund. If this mission opens a refund
          window, eligible contributors must redeem their tokens before it closes. Check the
          mission’s terms for conditions and fees before you contribute.
        </p>
      </section>

      <section className={styles.section}>
        <h2 className={`${home.title} ${styles.sectionTitle}`}>When locked tokens are released</h2>
        <ReleaseChart />
      </section>

      {(hasToken || hasProject) && (
        <section className={styles.section}>
          <h2 className={`${home.title} ${styles.sectionTitle}`}>Check it yourself</h2>
          <div className={styles.more}>
            {hasToken && (
              <a
                className={home.ghost}
                href={`https://${isMainnet ? 'arbiscan.io' : 'sepolia.arbiscan.io'}/address/${
                  token.tokenAddress
                }`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View the token on Arbiscan
              </a>
            )}
            {hasProject && (
              <a
                className={home.ghost}
                href={`https://juicebox.money/v5/arb:${mission.projectId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                View the raise on Juicebox
              </a>
            )}
          </div>
        </section>
      )}

      <VestingWithdraw missionId={mission?.id} token={token} />
    </>
  )
}
