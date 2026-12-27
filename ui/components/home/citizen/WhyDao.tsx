import { OPEN_RECORDS } from 'const/citizenHomeContent'
import Link from 'next/link'
import { Arrow } from './CitizenButton'
import DaoControl from './DaoControl'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import f from './FlightRecord.module.css'
import s from './Sections.module.css'

/** Sits under the money figures: why they can be trusted, and where to check them. */
export default function WhyDao() {
  return (
    <div className={f.why} data-testid="why-dao">
      <DaoControl />
      <Reveal>
        <h3 className={`${styles.title} ${f.stopTitle}`}>Why a DAO?</h3>
        <p className={`${styles.lead} mt-4`}>
          A DAO is mission control with a seat for everyone. Citizens pitch projects, vote on them
          and follow the money, all in the open.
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
