import { CITIZEN_COUNT_LABEL, HERO_FILM } from 'const/citizenHomeContent'
import { HOME_FILM_VIMEO_ID } from 'const/homePageContent'
import Head from 'next/head'
import { useEffect, useRef, useState } from 'react'
import type { HomeOffer } from '@/lib/citizen/freeMonth'
import CitizenButton from './CitizenButton'
import FilmModal from './FilmModal'
import hero from './CitizenHero.module.css'
import styles from './CitizenHome.module.css'

const TALL = '(max-aspect-ratio: 4/5)'
const WIDE = 'not all and (max-aspect-ratio: 4/5)'
const MOTION = '(prefers-reduced-motion: no-preference)'
const STILL_ALT =
  'A lunar base at the south pole: two printed habitats, a third going up, pressurized modules, solar towers, rovers, astronauts and a Starship, with Earth low in the black sky'

/** Waiting shows the film's first frame. Landed shows the base and stays there. */
type Phase = 'waiting' | 'flying' | 'landed'

/** Flies down to the base once, on load. Without motion or autoplay, the base is simply there. */
function DescentFilm() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [phase, setPhase] = useState<Phase>('waiting')

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!window.matchMedia(MOTION).matches || connection?.saveData) {
      setPhase('landed')
      return
    }
    const film = window.matchMedia(TALL).matches ? HERO_FILM.tall : HERO_FILM.wide
    video.src = video.canPlayType('video/webm; codecs="av01.0.08M.08"') ? film.webm : film.mp4
    video.muted = true
    let started = false
    const start = () => {
      started = true
      setPhase('flying')
    }
    const land = () => setPhase('landed')
    video.addEventListener('playing', start)
    video.addEventListener('ended', land)
    video.addEventListener('error', land)
    video.play().catch(land)
    // On a slow connection, show the base instead of an empty ridge.
    const patience = window.setTimeout(() => {
      if (started) return
      video.pause()
      land()
    }, 5000)
    return () => {
      window.clearTimeout(patience)
      video.removeEventListener('playing', start)
      video.removeEventListener('ended', land)
      video.removeEventListener('error', land)
    }
  }, [])

  return (
    <div className={hero.scene} data-phase={phase} data-testid="hero-scene">
      {/* next/image cannot swap crops by aspect ratio; these files are pre-sized WebP. */}
      <picture className={hero.start}>
        <source media={TALL} srcSet={HERO_FILM.tall.start} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HERO_FILM.wide.start} alt="" className={hero.fill} />
      </picture>
      <video
        ref={videoRef}
        className={`${hero.fill} ${hero.film}`}
        muted
        playsInline
        preload="auto"
        tabIndex={-1}
        aria-hidden
      />
      <picture className={hero.end}>
        <source media={TALL} srcSet={HERO_FILM.tall.end} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HERO_FILM.wide.end} alt={STILL_ALT} className={hero.fill} />
      </picture>
    </div>
  )
}

export default function CitizenHero({ offer }: { offer: HomeOffer }) {
  const [filmOpen, setFilmOpen] = useState(false)

  return (
    <section className={hero.stage} data-cta-location="hero" aria-labelledby="citizen-hero-title">
      <Head>
        <link
          key="hero-wide"
          rel="preload"
          as="image"
          media={`${WIDE} and ${MOTION}`}
          href={HERO_FILM.wide.start}
        />
        <link
          key="hero-tall"
          rel="preload"
          as="image"
          media={`${TALL} and ${MOTION}`}
          href={HERO_FILM.tall.start}
        />
      </Head>
      <DescentFilm />
      <div className={`${styles.wrap} ${hero.words}`}>
        <div>
          <h1
            id="citizen-hero-title"
            className={`${styles.display} ${styles.enterText} ${hero.h1}`}
            style={{ ['--d' as string]: '80ms' }}
          >
            The space program you can join.
          </h1>
          <p
            className={`${styles.lead} ${styles.enterText} ${hero.sub}`}
            style={{ ['--d' as string]: '180ms' }}
          >
            {CITIZEN_COUNT_LABEL}, building toward a permanent base on the Moon.
          </p>
        </div>
        <div
          className={`${styles.enterText} ${hero.actions}`}
          style={{ ['--d' as string]: '260ms' }}
        >
          <CitizenButton href={offer.ctaHref} testId="hero-cta">
            {offer.ctaLabel}
          </CitizenButton>
          {HOME_FILM_VIMEO_ID && (
            <button
              type="button"
              className={styles.ghost}
              onClick={() => setFilmOpen(true)}
              data-testid="hero-film"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
                <path d="M7 4.5v15l13-7.5z" fill="currentColor" />
              </svg>
              Watch the film
            </button>
          )}
          {offer.freeMonthNote && <p className={hero.note}>{offer.freeMonthNote}</p>}
        </div>
      </div>

      <FilmModal open={filmOpen} onClose={() => setFilmOpen(false)} />
    </section>
  )
}
