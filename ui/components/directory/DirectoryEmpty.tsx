import home from '../home/citizen/CitizenHome.module.css'
import styles from './Directory.module.css'

type DirectoryEmptyProps = {
  message: string
  action?: { label: string; onClick: () => void }
}

/** Stands in for a list with nothing to show, with a way out when there is one. */
export default function DirectoryEmpty({ message, action }: DirectoryEmptyProps) {
  return (
    <div className={styles.empty} role="status">
      <h2 className={home.title}>{message}</h2>
      {action && (
        <button type="button" className={home.ghost} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}
