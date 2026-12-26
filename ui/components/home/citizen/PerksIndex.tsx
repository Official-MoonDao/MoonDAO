import { PERKS } from 'const/citizenHomeContent'
import Link from 'next/link'
import { Arrow } from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function PerksIndex() {
  return (
    <section
      className={`${s.section} ${s.perksGround} ${styles.print}`}
      aria-labelledby="perks-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <h2
            id="perks-title"
            className={styles.title}
            style={{ fontSize: 'clamp(2rem, 3.4vw, 3.25rem)' }}
          >
            Plus the everyday perks.
          </h2>
        </Reveal>
        <Reveal as="ul" className={s.perks} delay={60}>
          {PERKS.map((perk) => (
            <li key={perk.title}>
              <Link href={perk.href} className={s.perkLink}>
                <span className={s.perkTitle}>{perk.title}</span>
                <span className={s.perkDetail}>{perk.detail}</span>
                <span className={s.perkMore}>
                  {perk.linkLabel}
                  <Arrow className={s.perkArrow} />
                </span>
              </Link>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
