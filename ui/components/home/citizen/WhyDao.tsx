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
              A DAO is an organization run by its members. Citizens pitch projects, debate proposals
              and see where the money goes.
            </p>
            <div className="mt-6">
              <CitizenButton href="/treasury" variant="link">
                See our spending
              </CitizenButton>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
