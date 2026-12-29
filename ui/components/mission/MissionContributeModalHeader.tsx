import { XMarkIcon } from '@heroicons/react/20/solid'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Mission.module.css'

interface MissionContributeModalHeaderProps {
  missionName?: string
  prize?: boolean
  onClose: () => void
}

export function MissionContributeModalHeader({
  missionName,
  prize = false,
  onClose,
}: MissionContributeModalHeaderProps) {
  return (
    <div className={styles.dialogHead}>
      <div>
        <h2 id="mission-contribute-title" className={home.title}>
          {prize ? 'Fund the prize' : 'Contribute to Mission'}
        </h2>
        {missionName && <p className={styles.fieldNote}>{missionName}</p>}
        {prize && (
          <p className={styles.fieldNote}>
            This contribution funds the prize pool through Launchpad. It does not place a bet.
          </p>
        )}
      </div>
      <button
        type="button"
        aria-label="Close contribution form"
        className={styles.close}
        onClick={onClose}
      >
        <XMarkIcon width={24} height={24} aria-hidden />
      </button>
    </div>
  )
}
