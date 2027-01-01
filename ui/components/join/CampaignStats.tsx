import styles from '@/components/home/citizen/CitizenHome.module.css'
import c from './Campaign.module.css'

/** The figures under a campaign page's first screen. */
export default function CampaignStats({ stats }: { stats: { value: string; label: string }[] }) {
  return (
    <div className={`${styles.print} ${c.night}`}>
      <div className={styles.wrap}>
        <ul className={`${c.stats} ${stats.length === 3 ? c.three : ''}`}>
          {stats.map(({ value, label }) => (
            <li key={label} className={c.stat}>
              <span className={`${styles.figure} ${c.statValue}`}>{value}</span>{' '}
              <span className={c.statLabel}>{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
