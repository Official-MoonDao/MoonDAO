import { PRESS } from 'const/citizenHomeContent'
import Image from 'next/image'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function PressStrip() {
  return (
    <section
      className={`${s.press} ${styles.print}`}
      aria-label="Press coverage"
      data-testid="press"
    >
      <div className={`${styles.wrap} ${s.pressRow}`}>
        <p className={s.pressLabel}>In the news</p>
        <ul className={s.pressLogos}>
          {PRESS.map((outlet) => (
            <li key={outlet.name} className={s.pressLogo}>
              <Image src={outlet.logo} alt={outlet.name} width={240} height={100} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
