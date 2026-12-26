import Image from 'next/image'
import Link from 'next/link'
import Backdrop from './Backdrop'
import { Arrow } from './CitizenButton'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

const RACES = [
  {
    name: 'Touchdown',
    question: 'Who makes the next landing on the Moon?',
    href: '/deprize/arb/1',
  },
  { name: 'First Tracks', question: 'Which rover drives 10 meters first?', href: '/deprize/arb/2' },
  { name: 'Water Ice', question: 'Who confirms water ice first?', href: '/deprize/arb/3' },
]

export default function MoonBaseGame() {
  return (
    <section
      className={`${s.section} ${styles.print}`}
      data-cta-location="moonbase"
      aria-labelledby="game-title"
    >
      <Backdrop src="/assets/home-print/contours.webp">
        <div className={s.contourShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.split}`}>
        <Reveal picture>
          <Link
            href="/moonbase"
            className={`${s.gameFrame} block`}
            aria-label="Explore Moon Base Zero"
          >
            <Image
              src="/assets/home-print/lander.webp"
              alt="A lander rests on the lunar surface with Earth in a blue and orange dusk sky"
              fill
              sizes="(min-width: 1024px) 56vw, 100vw"
              className={s.gameImg}
            />
          </Link>
        </Reveal>
        <Reveal delay={80}>
          <h2
            id="game-title"
            className={styles.title}
            style={{ fontSize: 'clamp(2rem, 3.4vw, 3.25rem)' }}
          >
            Predict the race, then build your own base.
          </h2>
          <p className={`${styles.body} mt-4`}>
            Moon Base Zero maps a full base on real NASA terrain. Forecast which teams land, drive
            and find water first, then build your base from the hardware you picked. Free to play.
          </p>
          <ul className={s.races}>
            {RACES.map((race) => (
              <li key={race.name}>
                <Link href={race.href} className={s.raceLink}>
                  <span className={s.raceName}>{race.name}</span>
                  <span className={s.raceQ}>{race.question}</span>
                  <Arrow className={s.raceArrow} />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <CitizenButton href="/moonbase" variant="link">
              Explore Moon Base Zero
            </CitizenButton>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
