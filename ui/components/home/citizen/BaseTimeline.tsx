import { BASE_BEATS } from 'const/citizenHomeContent'
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import usePinnedMotion from './usePinnedMotion'
import base from './BaseTimeline.module.css'
import styles from './CitizenHome.module.css'

const LAST = BASE_BEATS.length - 1
const WINDOW_SIZES = '(min-width: 768px) 58vw, 100vw'

function BeatLink({ href, label }: { href: string; label: string }) {
  return (
    <CitizenButton href={href} variant="link" external={href.startsWith('http')}>
      {label}
    </CitizenButton>
  )
}

function HeldStage({ ctaHref }: { ctaHref: string }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  })
  const fill = useTransform(scrollYProgress, [0, 0.94], [0, 1])

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    const next = Math.min(LAST, Math.max(0, Math.floor(value * BASE_BEATS.length * 1.04)))
    setActive((current) => (current === next ? current : next))
  })

  return (
    <div ref={trackRef} className={base.track}>
      <div className={base.stage}>
        <div className={`${styles.wrap} ${base.grid}`}>
          <div aria-hidden>
            <div className={base.window}>
              {BASE_BEATS.map((beat, i) => (
                <div key={beat.year} className={base.frame} data-active={i === active}>
                  <Image
                    src={beat.image}
                    alt=""
                    fill
                    sizes={WINDOW_SIZES}
                    className={base.frameImg}
                  />
                </div>
              ))}
              <span className={base.pieceTag}>
                <span className={base.pieceDot} />
                Adds: {BASE_BEATS[active].piece}
              </span>
            </div>
            <div className={base.ticks}>
              <span className={base.ticksRail} />
              <motion.span className={base.ticksFill} style={{ scaleX: fill }} />
              {BASE_BEATS.map((beat, i) => (
                <span key={beat.year} className={base.tick} data-reached={i <= active}>
                  {beat.year === 'Next' ? 'Next' : `’${beat.year.slice(2)}`}
                </span>
              ))}
            </div>
          </div>

          <div className={base.copy}>
            <div className={base.yearStack} aria-hidden>
              {BASE_BEATS.map((beat, i) => (
                <span
                  key={beat.year}
                  className={`${styles.figure} ${base.year}`}
                  data-active={i === active}
                  data-state={i < active ? 'past' : 'next'}
                >
                  {beat.year}
                </span>
              ))}
            </div>
            <div className={`${base.textStack} mt-3 md:mt-6`}>
              {BASE_BEATS.map((beat, i) => (
                <div key={beat.year} className={base.beatText} data-active={i === active}>
                  <p className={base.beatTitle} aria-hidden>
                    {beat.title}
                  </p>
                  {beat.link && (
                    <div className="mt-3">
                      <BeatLink href={beat.link.href} label={beat.link.label} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className={`${base.cta} mt-6 md:mt-8`} data-active={active === LAST}>
              <CitizenButton href={ctaHref}>Add the next piece</CitizenButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function StackedBeats({ ctaHref }: { ctaHref: string }) {
  return (
    <ol className={`${styles.wrap} ${base.list}`}>
      {BASE_BEATS.map((beat) => (
        <li key={beat.year} className={base.listItem}>
          <div>
            <p className={`${styles.figure} text-6xl md:text-8xl`}>{beat.year}</p>
            <p className={`${base.beatTitle} mt-3`}>{beat.title}</p>
            {beat.link && (
              <div className="mt-3">
                <BeatLink href={beat.link.href} label={beat.link.label} />
              </div>
            )}
          </div>
          <div className={base.window}>
            <Image
              src={beat.image}
              alt={beat.imageAlt}
              fill
              sizes={WINDOW_SIZES}
              className={base.frameImg}
            />
            <span className={base.pieceTag}>
              <span className={base.pieceDot} />
              Adds: {beat.piece}
            </span>
          </div>
        </li>
      ))}
      <li>
        <CitizenButton href={ctaHref}>Add the next piece</CitizenButton>
      </li>
    </ol>
  )
}

export default function BaseTimeline({ ctaHref }: { ctaHref: string }) {
  const pinned = usePinnedMotion()
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  const stacked = hydrated && !pinned

  return (
    <section className={base.section} data-cta-location="base" aria-labelledby="base-title">
      <div className={`${styles.wrap} ${base.intro}`}>
        <Reveal>
          <h2 id="base-title" className={styles.heading} style={{ maxWidth: '14ch' }}>
            Piece by piece, the base is taking shape.
          </h2>
        </Reveal>
        <Reveal delay={80}>
          <p className={`${styles.body} mt-5 md:mt-6 md:text-lg`}>
            Five years of Citizens funding, flying and building. Scroll to watch the base come
            together in Moon Base Zero, our simulation on real NASA terrain.
          </p>
        </Reveal>
      </div>

      {stacked ? (
        <StackedBeats ctaHref={ctaHref} />
      ) : (
        <>
          <ol className="sr-only">
            {BASE_BEATS.map((beat) => (
              <li key={beat.year}>
                {beat.year}: {beat.title} Adds: {beat.piece}.
              </li>
            ))}
          </ol>
          <HeldStage ctaHref={ctaHref} />
        </>
      )}
    </section>
  )
}
