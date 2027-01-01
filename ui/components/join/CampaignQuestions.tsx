import type { ReactNode } from 'react'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import FAQs from '@/components/layout/FAQs'
import c from './Campaign.module.css'

type CampaignQuestionsProps = {
  title: string
  faqs: { question: ReactNode; answer: ReactNode }[]
  className?: string
}

/** The questions people ask before they join. */
export default function CampaignQuestions({ title, faqs, className = '' }: CampaignQuestionsProps) {
  return (
    <section className={`${s.section} ${styles.print} ${className}`}>
      <div className={`${styles.wrap} ${c.questions}`}>
        <Reveal>
          <h2 className={styles.heading} style={{ maxWidth: '10ch' }}>
            {title}
          </h2>
        </Reveal>
        <FAQs faqs={faqs} />
      </div>
    </section>
  )
}
