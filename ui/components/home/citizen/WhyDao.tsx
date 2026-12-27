import { COUNTRY_COUNT, OPEN_RECORDS } from 'const/citizenHomeContent'
import Link from 'next/link'
import { Arrow } from './CitizenButton'
import DaoWorld from './DaoWorld'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import f from './FlightRecord.module.css'
import s from './Sections.module.css'

/** Sits under the money figures: why they can be trusted, and where to check them. */
export default function WhyDao() {
  return (
    <div className={f.why} data-testid="why-dao">
      <DaoWorld />
      <Reveal>
        <h3 className={`${styles.title} ${f.stopTitle}`}>Why a DAO?</h3>
        <p className={`${styles.lead} mt-4`}>
          Because a home on the Moon should belong to everyone, and be built in the open.
        </p>
        <p className={`${styles.body} mt-4`}>
          A DAO is an organization its members run together online. No single boss, company or
          country owns it. Citizens in {COUNTRY_COUNT} countries take part, and anyone can check our
          work.
        </p>
      </Reveal>
      <Reveal as="ul" className={s.teamList} delay={60}>
        {OPEN_RECORDS.map((record) => (
          <li key={record.title}>
            <Link href={record.href} className={s.raceLink}>
              <span className={s.raceName}>{record.title}</span>
              <Arrow className={s.raceArrow} />
              <span className={s.raceQ}>{record.detail}</span>
            </Link>
          </li>
        ))}
      </Reveal>
    </div>
  )
}
