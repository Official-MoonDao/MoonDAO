import { MARKETPLACE_SAVING_ID } from 'const/joinBenefits'
import Link from 'next/link'
import type { OpenRole } from '@/lib/home/openRoles'
import CitizenButton, { Arrow } from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import j from './JoinPage.module.css'

export default function WorkSection({
  roles,
  trainingSaving,
}: {
  roles: OpenRole[]
  trainingSaving: number | null
}) {
  return (
    <section
      id="work"
      className={`${s.section} ${styles.print} ${j.workGround} ${j.anchor}`}
      data-cta-location="work"
      aria-labelledby="work-title"
    >
      <div className={`${styles.wrap} ${j.work}`}>
        <Reveal>
          <h2 id="work-title" className={styles.heading} style={{ maxWidth: '11ch' }}>
            Find work in space.
          </h2>
          <p className={`${styles.lead} mt-5`}>
            Anyone can browse the jobs board. Only Citizens see how to apply.
          </p>
          <div className="mt-4">
            <CitizenButton href="/jobs" variant="link">
              See the jobs board
            </CitizenButton>
          </div>
        </Reveal>
        <div>
          {roles.length > 0 && (
            <Reveal as="ul" className={j.roles} data-testid="open-roles">
              {roles.map((role) => (
                <li key={role.id}>
                  <Link href={`/jobs/${role.id}`} className={s.raceLink}>
                    <span className={s.raceName}>{role.title}</span>
                    <Arrow className={s.raceArrow} />
                    {role.pay && <span className={s.raceQ}>{role.pay}</span>}
                  </Link>
                </li>
              ))}
            </Reveal>
          )}
          <div id={MARKETPLACE_SAVING_ID} className={j.anchor}>
            <Reveal className={j.training} data-testid="marketplace-saving">
              <p className={`${styles.figure} ${j.trainingFigure}`}>
                {trainingSaving ? `$${trainingSaving}` : '10%'}
              </p>
              <div>
                <p>
                  {trainingSaving
                    ? 'saved on spaceflight training with The Inspired 24. Citizens skip the 10% fee others pay on the Marketplace.'
                    : 'is the fee others pay on top of Marketplace prices. Citizens skip it.'}
                </p>
                <CitizenButton href="/marketplace" variant="link">
                  See the Marketplace
                </CitizenButton>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
