import { ReactNode } from 'react'
import styles from './Action.module.css'

type ActionProps = {
  title: string
  description: ReactNode
  icon: ReactNode
  onClick?: () => void
  disabled?: boolean
}

export default function Action({
  title,
  description,
  icon,
  onClick,
  disabled = false,
}: ActionProps) {
  return (
    <button
      type="button"
      data-testid="action-container"
      className={styles.action}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}
      <span>
        <span className={styles.title}>{title}</span>
        <span className={styles.text}>{description}</span>
      </span>
    </button>
  )
}
