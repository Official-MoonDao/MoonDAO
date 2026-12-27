import { HOME_RACES, RACE_STILLS } from 'const/citizenHomeContent'
import Image from 'next/image'
import Link from 'next/link'
import { KeyboardEvent, useId, useRef, useState } from 'react'
import type { HomeRaceData } from '@/lib/home/readHomeRaces'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import g from './MoonBaseGame.module.css'
import s from './Sections.module.css'

const PICTURE_SIZES = '(min-width: 1024px) 60vw, 100vw'

const percent = (share: number) => `${Math.round(share * 100)}%`

function RaceExplorer({ races }: { races: HomeRaceData[] }) {
  const [active, setActive] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const baseId = useId()
  const race = races[active]
  const copy = HOME_RACES.find((item) => item.id === race.id) ?? HOME_RACES[active]
  const contender = race.contenders.find((item) => item.projectId === picked)
  const still = contender && RACE_STILLS[contender.projectId]
  const top = Math.max(...race.contenders.map((item) => item.share ?? 0), 0.01)

  const choose = (index: number) => {
    setActive(index)
    setPicked(null)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (active + step + races.length) % races.length
    choose(next)
    tabs.current[next]?.focus()
  }

  return (
    <div className={g.explorer} data-testid="race-explorer">
      <div className={g.picture}>
        {/* The race pictures stay loaded underneath, so a team still that is loading never shows black. */}
        {HOME_RACES.map((item) => (
          <Image
            key={item.id}
            src={item.image}
            alt={item === copy && !still ? item.imageAlt : ''}
            aria-hidden={item !== copy || !!still}
            fill
            sizes={PICTURE_SIZES}
            className={g.still}
            data-shown={item === copy}
          />
        ))}
        {race.contenders.map((item) => {
          const src = RACE_STILLS[item.projectId]
          if (!src) return null
          const shown = item === contender
          return (
            <Image
              key={item.projectId}
              src={src}
              alt={shown ? item.name : ''}
              aria-hidden={!shown}
              fill
              sizes={PICTURE_SIZES}
              className={g.still}
              data-shown={shown}
            />
          )
        })}
      </div>

      <div className={g.panel}>
        <div className={g.tabs} role="tablist" aria-label="Moon races" onKeyDown={onKeyDown}>
          {races.map((item, i) => (
            <button
              key={item.id}
              ref={(node) => {
                tabs.current[i] = node
              }}
              id={`${baseId}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`${baseId}-panel`}
              tabIndex={i === active ? 0 : -1}
              className={g.tab}
              onClick={() => choose(i)}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${active}`}>
          <h3 className={`${styles.title} ${g.question}`}>{copy.question}</h3>
          <ul className={g.contenders} key={race.id}>
            {race.contenders.map((item) => (
              <li key={item.projectId}>
                <button
                  type="button"
                  className={g.contender}
                  aria-pressed={item.projectId === picked}
                  onClick={() => setPicked(item.projectId === picked ? null : item.projectId)}
                >
                  <span className={g.name}>
                    {item.name}
                    {item.maker && <span className={g.maker}>{item.maker}</span>}
                  </span>
                  {item.share != null && (
                    <>
                      <span className={g.share}>{percent(item.share)}</span>
                      <span className={g.track} aria-hidden>
                        <span
                          className={g.fill}
                          style={{ ['--w' as string]: String(item.share / top) }}
                        />
                      </span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className={g.action}>
            <CitizenButton href={race.href} testId="race-cta">
              Make Your Call
            </CitizenButton>
            <p className={g.free}>
              Free to play.
              {race.contenders.some((item) => item.share != null) &&
                ` ${race.forecasters} Citizens have called it so far.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function MoonBaseGame({ races }: { races: HomeRaceData[] }) {
  return (
    <section className={s.section} data-cta-location="moonbase" aria-labelledby="game-title">
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="game-title" className={styles.heading} style={{ maxWidth: '15ch' }}>
            Call the race. Then build your own base.
          </h2>
          <p className={`${styles.body} mt-6 md:text-lg`}>
            Real missions are racing to the Moon right now. Pick who gets there first, then build a
            base from the hardware you backed.
          </p>
        </Reveal>

        {races.length > 0 && (
          <Reveal picture>
            <RaceExplorer races={races} />
          </Reveal>
        )}

        <Reveal picture>
          <Link href="/moonbase" className={g.base} data-testid="moonbase-link">
            <Image
              src="/assets/home-race/base.webp"
              alt="Moon Base Zero from above: roads, landing pads, solar towers and printed habitats on a real ridge at the lunar south pole"
              fill
              sizes="(min-width: 1440px) 1300px, 100vw"
              className={g.baseImg}
            />
            <span className={g.baseWords}>
              <span className={`${styles.title} ${g.baseTitle}`}>Walk around Moon Base Zero</span>
              <span className={g.baseBody}>
                Every road, pad and habitat, in 3D, on NASA&apos;s own map of the ridge.
              </span>
            </span>
            <span className={`${styles.ghost} ${g.baseGo}`}>Open the Base</span>
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
