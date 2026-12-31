import { getMissionContributorTiers } from 'const/missionContributorTiers'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Mission.module.css'

type MissionContributorTiersPanelProps = {
  missionId: unknown
  /** Puts a tier's amount in the contribution form. Left out when the raise is closed. */
  onPick?: (amountUsd: number) => void
}

/** What supporters get at each amount, when the mission has such tiers. */
export default function MissionContributorTiersPanel({
  missionId,
  onPick,
}: MissionContributorTiersPanelProps) {
  const tiers = getMissionContributorTiers(missionId)
  if (tiers.length === 0) return null

  return (
    <section className={styles.section}>
      <h2 className={`${home.title} ${styles.sectionTitle}`}>Support tiers</h2>
      <ul className={styles.rows}>
        {tiers.map((tier) => {
          const amount = `$${tier.amountUsd.toLocaleString('en-US')}`
          return (
            <li key={tier.amountUsd} className={`${styles.row} ${onPick ? styles.pickable : ''}`}>
              <p className={styles.rowKey}>{amount}</p>
              <div>
                <h3 className={styles.rowTitle}>{tier.title}</h3>
                <p className={styles.rowText}>{tier.description}</p>
              </div>
              {onPick && (
                <button
                  type="button"
                  className={styles.small}
                  aria-label={`Choose ${amount}, ${tier.title}`}
                  onClick={() => onPick(tier.amountUsd)}
                >
                  Choose
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
