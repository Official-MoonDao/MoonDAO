import { ReactNode } from 'react'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Profile.module.css'

type ProfileSectionProps = {
  id?: string
  title?: string
  /** Sits at the right of the title. */
  action?: ReactNode
  children: ReactNode
}

export default function ProfileSection({ id, title, action, children }: ProfileSectionProps) {
  return (
    <section id={id} className={styles.section}>
      {(title || action) && (
        <div className={styles.sectionHead}>
          {title && <h2 className={home.title}>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
