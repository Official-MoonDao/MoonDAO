import CitizenButton from './CitizenButton'
import DaoControl from './DaoControl'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

/** Why the organization is a DAO, and the public record that backs it up. */
export default function WhyDao() {
  return (
    <section
      className={`${s.section} ${s.whyGround} ${styles.print}`}
      data-cta-location="why-dao"
      data-testid="why-dao"
      aria-labelledby="why-title"
    >
      <div className={`${styles.wrap} ${s.why}`}>
        <DaoControl />
        <Reveal className={s.whyWords}>
          <h2 id="why-title" className={styles.heading}>
            Why a DAO?
          </h2>
          <div>
            <p className={styles.lead}>
              A DAO is mission control with a seat for everyone. Citizens pitch projects, debate
              every proposal and follow the money, all in the open.
            </p>
            <div className="mt-6">
              <CitizenButton href="/treasury" variant="link">
                Follow the money
              </CitizenButton>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
