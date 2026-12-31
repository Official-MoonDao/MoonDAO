import { MOON_BASE_STEPS, type MoonBaseStep } from 'const/citizenHomeContent'
import MARKS from 'const/homeMoonBaseMarks.json'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import type { LadderStandings, RaceStanding } from '@/lib/home/readLadderStandings'
import CitizenButton from './CitizenButton'
import StepIcon from './StepIcon'
import styles from './CitizenHome.module.css'
import m from './MoonBase.module.css'

const SIZES = '(min-width: 900px) 100vw, 215vw'
const ART = '/assets/home-base'
const LAST = MOON_BASE_STEPS.length
// How long each step is held before the next one starts.
const HOLD_MS = [0, 3800, 5200, 5200, 6000]

type Layer = {
  name: string
  /** The step this layer arrives on. */
  step: number
  /** How it arrives: drawn as a blueprint, swept in by sunlight, or as nightfall. */
  as: 'lines' | 'sunlight' | 'dusk'
}

// Bottom to top. Each step's machines are a blueprint while their race is open, and
// turn solid when the next step begins.
const LAYERS: Layer[] = [
  { name: 'lines-land', step: 1, as: 'lines' },
  { name: 'land', step: 2, as: 'sunlight' },
  { name: 'lines-drive', step: 2, as: 'lines' },
  { name: 'drive', step: 3, as: 'sunlight' },
  { name: 'lines-water', step: 3, as: 'lines' },
  { name: 'night', step: 4, as: 'dusk' },
  { name: 'lines-night', step: 4, as: 'lines' },
  { name: 'base', step: 5, as: 'sunlight' },
]

const LINES = LAYERS.filter((layer) => layer.as === 'lines').map((layer) => layer.name)

const ARRIVAL = { lines: m.lines, sunlight: m.solid, dusk: m.dusk }

const list = (names: string[]) => {
  const others = names.length - 3
  return others > 0 ? `${names.slice(0, 3).join(', ')} and ${others} more` : names.join(', ')
}

/** One line on who is in it: the favorites while the market has any, else the field. */
function Field({ standing }: { standing: RaceStanding }) {
  const { leaders, contenders, open } = standing
  const label = leaders ? 'Best chances today' : open ? 'In the race' : 'Working on it'
  if (!contenders.length) return null
  return (
    // One sentence to a screen reader, a small chart to everyone else.
    <p className={m.field}>
      <span className={m.fieldLabel}>
        {label}
        <span className="sr-only">: </span>
      </span>
      {leaders ? (
        leaders.map((leader, i) => (
          <span key={leader.name} className={m.chance}>
            {i > 0 && <span className="sr-only">, </span>}
            <span>{leader.name}</span> <b>{leader.percent}%</b>
            <span className={m.bar} aria-hidden>
              <span style={{ transform: `scaleX(${leader.percent / 100})` }} />
            </span>
          </span>
        ))
      ) : (
        <span className={m.names}>{list(contenders)}</span>
      )}
    </p>
  )
}

function Detail({
  step,
  standings,
  shown,
}: {
  step: MoonBaseStep
  standings: LadderStandings
  shown: boolean
}) {
  const standing = step.race && standings[step.race]
  const figure = step.figure ?? {
    value: String(standing?.contenders.length ?? ''),
    unit: 'teams racing',
  }
  return (
    <div className={m.detail} data-on={shown}>
      <p className={`${styles.figure} ${m.figure}`}>
        {figure.before && <span className={m.unit}>{figure.before}</span>}
        {figure.value}
        {figure.unit && <span className={m.unit}>{figure.unit}</span>}
      </p>
      <div className={m.question}>
        <h3 className={styles.title}>{step.title}</h3>
        <p className={`${styles.body} ${m.detailText}`}>{step.detail}</p>
      </div>
      {standing && <Field standing={standing} />}
      <div className={m.action}>
        <CitizenButton href={(standing ?? standings.touchdown).href} variant="ghost">
          {standing ? 'Predict for free' : 'Predict who lands next'}
        </CitizenButton>
      </div>
    </div>
  )
}

/**
 * The base, built one capability at a time. Every step adds the machines racing to do
 * it to the same scene, so the ladder and the picture are one thing. It runs on its own
 * clock instead of the scroll position, and only moves layers the GPU can move alone,
 * so it never competes with scrolling.
 */
export default function MoonBase({ standings }: { standings: LadderStandings }) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(1)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set())
  const [autoplay, setAutoplay] = useState(true)

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const preload = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setNear(true)
        if (!document.documentElement.classList.contains('ch-motion')) setStep(LAST)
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

  const nextReady = LAYERS.every((layer) => layer.step > step + 1 || loaded.has(layer.name))

  const running = autoplay && inView && nextReady && step < LAST

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setStep(step + 1), HOLD_MS[step])
    return () => clearTimeout(timer)
  }, [running, step])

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
          Four things have to work first. We&apos;re turning each into a prize race.
        </p>
      </div>

      <div ref={sceneRef} className={m.scene} data-step={step} data-testid="moon-base">
        <div className={m.camera}>
          <Image
            src={`${ART}/ground.webp`}
            alt="Moon Base Zero, MoonDAO's simulated base near the lunar south pole. Landers, rovers, ice prospectors and night power units arrive in turn, and a town goes up behind them."
            fill
            sizes={SIZES}
            className={m.img}
          />
          {near &&
            LAYERS.map((layer) => (
              <div
                key={layer.name}
                className={m.stage}
                data-on={inView && step >= layer.step && loaded.has(layer.name)}
                data-testid={`base-${layer.name}`}
              >
                <div className={`${m.wipe} ${ARRIVAL[layer.as]}`}>
                  <div className={m.unwipe}>
                    <Image
                      src={`${ART}/${layer.name}.webp`}
                      alt=""
                      fill
                      sizes={SIZES}
                      loading="eager"
                      className={m.img}
                      onLoad={() => setLoaded((names) => new Set(names).add(layer.name))}
                    />
                  </div>
                  {layer.as === 'lines' && <span className={m.scan} />}
                  {layer.as === 'sunlight' && <span className={m.sunbeam} />}
                </div>
              </div>
            ))}
          {MOON_BASE_STEPS.map((item, i) =>
            item.labels.map(({ projectId, label }) => {
              const { x, y } = MARKS[projectId as keyof typeof MARKS]
              return (
                <span
                  key={projectId}
                  className={m.callout}
                  data-on={inView && step === i + 1 && loaded.has(LINES[i])}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  aria-hidden
                >
                  {label}
                </span>
              )
            })
          )}
        </div>
      </div>

      <div className={`${styles.wrap} ${m.panel}`}>
        <div
          className={m.tabs}
          role="group"
          aria-label="Steps to a Moon base"
          data-running={running}
          style={{ ['--hold' as string]: `${HOLD_MS[step] ?? 0}ms` }}
        >
          {MOON_BASE_STEPS.map((item, i) => (
            <button
              key={item.tab}
              type="button"
              className={m.tab}
              aria-pressed={step === i + 1}
              data-done={step > i + 1}
              onClick={() => {
                setAutoplay(false)
                setInView(true)
                setStep(i + 1)
              }}
            >
              <span className={m.stop}>
                <StepIcon name={item.tab} />
              </span>
              <span className={m.tabName}>{item.tab}</span>
              <span className={m.tabRace}>{item.name}</span>
            </button>
          ))}
        </div>
        <div className={m.details}>
          {MOON_BASE_STEPS.map((item, i) => (
            <Detail key={item.tab} step={item} standings={standings} shown={step === i + 1} />
          ))}
        </div>
        <p className={m.note}>
          Simulated scene. The machines stand together here for the picture. NASA plans to land a
          kilometer or more from the crew.
        </p>
      </div>
    </section>
  )
}
