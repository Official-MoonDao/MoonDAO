import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import c from './Campaign.module.css'

type CampaignStepsProps = {
  title: string
  lead?: string
  steps: { title: string; body: string }[]
  className?: string
}

/** What happens between deciding to join and being in, in numbered steps. */
export default function CampaignSteps({
  title,
  lead,
  steps,
  className = c.fromViolet,
}: CampaignStepsProps) {
  return (
    <section className={`${s.section} ${styles.print} ${className}`}>
      <div className={styles.wrap}>
        <Reveal className={c.head}>
          <h2 className={styles.heading}>{title}</h2>
          {lead && <p className={styles.lead}>{lead}</p>}
        </Reveal>
        <Reveal as="ol" className={`${s.nextSteps} ${c.steps}`} delay={60}>
          {steps.map((step, i) => (
            <li key={step.title} className={s.nextStep}>
              <span className={s.nextNumber} aria-hidden>
                {i + 1}
              </span>
              <div>
                <h3 className={s.nextName}>{step.title}</h3>
                <p className={s.nextDetail}>{step.body}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
