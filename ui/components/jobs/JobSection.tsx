import { ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './JobPage.module.css'

type JobSectionProps = {
  id?: string
  header: string
  children: ReactNode
}

export default function JobSection({ id, header, children }: JobSectionProps) {
  return (
    <section id={id} className={styles.section}>
      <h2 className={home.title}>{header}</h2>
      {children}
    </section>
  )
}

export function JobBulletList({ items }: { items: string[] }) {
  return (
    <ul className={styles.list}>
      {items.map((item, i) => (
        <li key={`${i}-${item.slice(0, 24)}`}>{item}</li>
      ))}
    </ul>
  )
}

export function JobStepList({ steps }: { steps: { label: string; detail?: string }[] }) {
  return (
    <ol className={`${styles.list} ${styles.steps}`}>
      {steps.map((step, i) => (
        <li key={`${i}-${step.label}`}>
          <strong>{step.label}</strong>
          {step.detail && <p>{step.detail}</p>}
        </li>
      ))}
    </ol>
  )
}
