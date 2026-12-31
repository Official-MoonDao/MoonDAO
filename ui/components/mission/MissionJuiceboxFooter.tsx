import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Mission.module.css'

type MissionJuiceboxFooterProps = {
  projectId: number
  isManager: boolean
}

export default function MissionJuiceboxFooter({
  projectId,
  isManager,
}: MissionJuiceboxFooterProps) {
  return (
    <p className={styles.juicebox}>
      <a
        className={home.link}
        href={`https://juicebox.money/v5/arb:${projectId}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>
          View this mission’s funding on Juicebox
          {isManager && ' (Edit Project)'}
        </span>
        <Arrow className={home.linkArrow} />
      </a>
    </p>
  )
}
