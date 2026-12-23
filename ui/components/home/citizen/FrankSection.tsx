import Image from 'next/image'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function FrankSection() {
  return (
    <section className={s.section} data-cta-location="frank" aria-labelledby="frank-title">
      <div className={styles.wrap}>
        <Reveal picture>
          <div className="relative">
            <div className={s.frankFrame}>
              <Image
                src="/assets/updates/frank-zephalto/hero.jpg"
                alt="A pressurized capsule hangs beneath a stratospheric balloon high above the curve of the Earth"
                fill
                sizes="(min-width: 1440px) 1300px, 100vw"
                className={s.frankImg}
              />
            </div>
            <div className={s.frankCopy}>
              <h2 id="frank-title" className={`${styles.display} ${s.frankHeading}`}>
                Win the seat beside Frank White.
              </h2>
              <p className={`${styles.body} mt-5`}>
                Frank named the Overview Effect. MoonDAO secured a whole capsule to fly him to the
                edge of space. The seat beside him goes to a Citizen, chosen by the community.
              </p>
              <ul className={s.facts}>
                <li className={s.fact}>About 25 km up</li>
                <li className={s.fact}>3 hours at the top</li>
                <li className={s.fact}>Citizens only</li>
              </ul>
              <div className="mt-6">
                <CitizenButton href="/frank" variant="link">
                  How the seat is chosen
                </CitizenButton>
              </div>
            </div>
          </div>
        </Reveal>
        <p className={s.frankCaption}>
          Illustration of a Zephalto flight. Open to Citizens 18 and over who have not been to
          space.
        </p>
      </div>
    </section>
  )
}
