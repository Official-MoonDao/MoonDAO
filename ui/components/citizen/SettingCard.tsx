import { ReactNode } from 'react'
import flow from '@/components/onboarding/flow/Flow.module.css'
import styles from './Settings.module.css'

type SettingCardProps = {
  title: string
  /** What is set now, or what the setting does. */
  detail?: ReactNode
  /** Sits to the right of the title. */
  action?: ReactNode
  error?: string | null
  children?: ReactNode
  testId: string
}

/** One setting: what it is, what it is set to, and the way to change it. */
export default function SettingCard({
  title,
  detail,
  action,
  error,
  children,
  testId,
}: SettingCardProps) {
  return (
    <section aria-label={title} data-testid={testId} className={styles.row}>
      <div className={styles.line}>
        <div className="min-w-0">
          <h2 className={styles.title}>{title}</h2>
          {detail && <div className={`${flow.text} ${styles.detail}`}>{detail}</div>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children && <div className="pt-4">{children}</div>}
      {error && (
        <p role="alert" className={`${flow.alert} pt-3`}>
          {error}
        </p>
      )}
    </section>
  )
}
