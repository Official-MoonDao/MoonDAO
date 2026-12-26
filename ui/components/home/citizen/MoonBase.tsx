import { MOON_BASE_PHASES } from 'const/citizenHomeContent'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import styles from './CitizenHome.module.css'
import m from './MoonBase.module.css'

const SIZES = '(min-width: 900px) 100vw, 215vw'
const ART = '/assets/home-base'
const LATER_LAYERS = ['lines-2', 'phase-2', 'lines-3', 'phase-3']
// How long each phase is held before the next one is built over it.
const HOLD_MS = [0, 1500, 4600]

const LAST_PHASE = MOON_BASE_PHASES.length

/**
 * NASA's three Moon Base renderings share one camera, so the base can build
 * itself: new hardware is drawn as a blueprint, then a sweep of sunlight turns
 * it solid. It runs on its own clock instead of the scroll position, and only
 * moves layers the GPU can move alone, so it never competes with scrolling.
 */
export default function MoonBase() {
  const sceneRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState(1)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const [loaded, setLoaded] = useState(0)
  const [autoplay, setAutoplay] = useState(true)

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const preload = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setNear(true)
        if (!document.documentElement.classList.contains('ch-motion')) setPhase(LAST_PHASE)
        preload.disconnect()
      },
      { rootMargin: '100% 0px' }
    )
    const start = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setInView(true)
        start.disconnect()
      },
      { threshold: 0.45 }
    )
    preload.observe(scene)
    start.observe(scene)
    return () => {
      preload.disconnect()
      start.disconnect()
    }
  }, [])

  const ready = loaded >= LATER_LAYERS.length

  useEffect(() => {
    if (!autoplay || !inView || !ready || phase >= LAST_PHASE) return
    const timer = setTimeout(() => setPhase(phase + 1), HOLD_MS[phase])
    return () => clearTimeout(timer)
  }, [autoplay, inView, ready, phase])

  const layer = (name: string) => (
    <Image
      src={`${ART}/${name}.webp`}
      alt=""
      fill
      sizes={SIZES}
      loading="eager"
      className={m.img}
      onLoad={() => setLoaded((count) => count + 1)}
    />
  )

  return (
    <section
      className={`${m.section} ${styles.print}`}
      data-cta-location="moon-base"
      aria-labelledby="mission-title"
    >
      <div className={`${styles.wrap} ${m.words}`}>
        <h2 id="mission-title" className={`${styles.heading} ${m.heading}`}>
          We&apos;re going back to the Moon. This time, to stay.
        </h2>
        <p className={`${styles.lead} ${m.sub}`}>
          Next comes a base where people live and work. Anyone can help build it.
        </p>
      </div>

      <div ref={sceneRef} className={m.scene} data-phase={phase} data-testid="moon-base">
        <div className={m.camera}>
          <Image
            src={`${ART}/phase-1.webp`}
            alt="NASA renderings of its Moon Base near the lunar South Pole, growing from landers and rovers to solar arrays, a pressurized rover and habitats"
            fill
            sizes={SIZES}
            className={m.img}
          />
          {near &&
            [2, 3].map((n) => (
              <div key={n} className={m.stage} data-on={phase >= n} data-testid={`base-phase-${n}`}>
                <div className={`${m.wipe} ${m.lines}`}>
                  <div className={m.unwipe}>{layer(`lines-${n}`)}</div>
                  <span className={m.scan} />
                </div>
                <div className={`${m.wipe} ${m.solid}`}>
                  <div className={m.unwipe}>{layer(`phase-${n}`)}</div>
                  <span className={m.sunbeam} />
                </div>
              </div>
            ))}
          {MOON_BASE_PHASES.map((item, i) =>
            item.callouts.map((callout) => (
              <span
                key={`${item.name}-${callout.x}`}
                className={m.callout}
                data-on={phase === i + 1}
                style={{ left: `${callout.x}%`, top: `${callout.y}%` }}
                aria-hidden
              >
                {callout.label}
              </span>
            ))
          )}
        </div>
      </div>

      <div className={`${styles.wrap} ${m.panel}`}>
        <div className={m.tabs} role="group" aria-label="NASA's Moon Base phases">
          {MOON_BASE_PHASES.map((item, i) => (
            <button
              key={item.name}
              type="button"
              className={m.tab}
              aria-pressed={phase === i + 1}
              onClick={() => {
                setAutoplay(false)
                setPhase(i + 1)
              }}
            >
              <span className={m.tabName}>Phase {i + 1}</span>
              <span className={m.tabDates}>{item.dates}</span>
            </button>
          ))}
        </div>
        <div className={m.details}>
          {MOON_BASE_PHASES.map((item, i) => (
            <div key={item.name} className={m.detail} data-on={phase === i + 1}>
              <p className={`${styles.figure} ${m.figure}`}>
                <span className={m.upTo}>Up to</span>
                {item.figure}
                <span className={m.unit}>{item.unit}</span>
              </p>
              <div>
                <h3 className={m.name}>{item.name}</h3>
                <p className={`${styles.body} mt-1`}>{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
        <p className={m.credit}>
          Plan and renderings:{' '}
          <a href="https://www.nasa.gov/moonbase/" target="_blank" rel="noopener noreferrer">
            NASA Moon Base
          </a>
          . Color treatment by MoonDAO.
        </p>
      </div>
    </section>
  )
}
