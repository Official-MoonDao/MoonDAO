import type { WhyJoinPillar } from 'const/joinPageContent'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import c from './Campaign.module.css'

export type JoinReason = Pick<WhyJoinPillar, 'header' | 'paragraph'>

type WhyJoinSectionProps = {
  title: string
  pillars: JoinReason[]
  className?: string
}

/** What a Citizen can do, each with what it does and doesn't promise. */
export default function WhyJoinSection({ title, pillars, className = '' }: WhyJoinSectionProps) {
  return (
    <section className={`${s.section} ${styles.print} ${className}`}>
      <div className={styles.wrap}>
        <Reveal>
          <h2 className={styles.heading} style={{ maxWidth: '14ch' }}>
            {title}
          </h2>
        </Reveal>
        <Reveal as="ul" className={`${c.topics} ${c.three}`} delay={60}>
          {pillars.map(({ header, paragraph }) => (
            <li key={header} className={c.topic}>
              <h3 className={c.topicName}>{header}</h3>
              <p className={c.topicText}>{paragraph}</p>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
