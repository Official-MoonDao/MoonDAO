import { HOME_RACE } from 'const/citizenHomeContent'
import Image from 'next/image'
import Link from 'next/link'
import type { RaceStanding } from '@/lib/home/readRaceStanding'
import Backdrop from './Backdrop'
import { Arrow } from './CitizenButton'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

function Standing({ standing }: { standing: RaceStanding }) {
  const { leaders, contenders } = standing
  if (!leaders) {
    const others = contenders.length - 3
    return (
      <span className={s.raceField}>
        {contenders.slice(0, 3).join(', ')}
        {others > 0 && ` and ${others} more`}
      </span>
    )
  }
  return (
    <span className={s.leaders}>
      {leaders.map((leader) => (
        <span key={leader.name} className={s.leader}>
          <span>{leader.name}</span>
          <span className={s.leaderPercent}>{leader.percent}%</span>
          <span className={s.leaderBar} style={{ ['--p' as string]: `${leader.percent}%` }} />
        </span>
      ))}
    </span>
  )
}

export default function MoonBaseGame({ standing }: { standing: RaceStanding }) {
  return (
    <section
      className={`${s.section} ${styles.print}`}
      data-cta-location="moonbase"
      aria-labelledby="game-title"
    >
      <Backdrop src="/assets/home-print/map-lines.webp">
        <div className={s.contourShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.split}`}>
        <Reveal picture>
          <Link href="/moonbase" className="block" aria-label="Explore Moon Base Zero">
            <span className={`${s.gameFrame} block`}>
              <Image
                src="/assets/updates/my-moonbase/hero.jpg"
                alt="Moon Base Zero: a crewed base on the lunar surface with a rocket on its pad, solar arrays and rovers"
                fill
                sizes="(min-width: 1024px) 56vw, 100vw"
                className={s.gameImg}
              />
            </span>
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
            Moon Base Zero is free to play, on real NASA terrain.
          </p>
          <div className={s.races}>
            <Link href={`/deprize/arb/${HOME_RACE.id}`} className={s.raceLink}>
              <span className={s.raceName}>{HOME_RACE.name}</span>
              <Arrow className={s.raceArrow} />
              <span className={s.raceQ}>{HOME_RACE.question}</span>
              <Standing standing={standing} />
            </Link>
          </div>
          {standing.leaders && (
            <p className={s.raceSource}>Chances right now, from the prize market.</p>
          )}
          <div className="mt-6">
            <CitizenButton href="/moonbase" variant="ghost">
              Explore Moon Base Zero
            </CitizenButton>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
