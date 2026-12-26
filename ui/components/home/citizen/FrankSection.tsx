import Image from 'next/image'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function FrankSection() {
  return (
    <section
      className={`${s.section} ${s.frankGround} ${styles.print}`}
      data-cta-location="frank"
      aria-labelledby="frank-title"
    >
      <div className={styles.wrap}>
        <Reveal picture>
          <div className="relative">
            <div className={s.frankFrame}>
              <Image
                src="/assets/home-frank-balloon.webp"
                alt="Illustration of a white passenger capsule hanging from a clear balloon at sunrise, high above the curve of the Earth"
                fill
                sizes="(min-width: 1440px) 1300px, (min-width: 900px) 100vw, 200vw"
                className={s.frankImg}
              />
            </div>
            <div className={s.frankCopy}>
              <h2 id="frank-title" className={`${styles.display} ${s.frankHeading}`}>
                Win the seat beside Frank White.
              </h2>
              <p className={`${styles.body} mt-5`}>
                Frank named the Overview Effect. MoonDAO booked a whole capsule to fly him to the
                edge of space. The community picks the Citizen who sits beside him.
              </p>
              <ul className={s.facts}>
                <li className={s.fact}>About 25 km up</li>
                <li className={s.fact}>3 hours at the top</li>
                <li className={s.fact}>Citizens only</li>
              </ul>
              <div className={s.frankActions}>
                <CitizenButton href="/mission/4" variant="ghost">
                  Back the flight
                </CitizenButton>
                <CitizenButton
                  href="/updates/frank-white-seat-to-near-space#how-the-community-picks-franks-seatmate"
                  variant="link"
                >
                  How the seat is chosen
                </CitizenButton>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
