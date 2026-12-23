import { MOON_CREDIT, MOON_IMAGES } from 'const/citizenHomeContent'
import { HOME_FILM_VIMEO_ID, homeFilm } from 'const/homePageContent'
import { motion, useScroll, useTransform } from 'framer-motion'
import Image from 'next/image'
import { useRef, useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CitizenButton from './CitizenButton'
import FilmModal from './FilmModal'
import usePinnedMotion from './usePinnedMotion'
import hero from './CitizenHero.module.css'
import styles from './CitizenHome.module.css'

const MOON_SIZES = '(min-width: 768px) min(132vh, 100vw), 150vw'

function visibleWhen(opacity: number) {
  return opacity < 0.02 ? 'hidden' : 'visible'
}

export default function CitizenHero({ offer }: { offer: CitizenOffer }) {
  const trackRef = useRef<HTMLElement>(null)
  const pinned = usePinnedMotion(768)
  const [filmOpen, setFilmOpen] = useState(false)

  const { scrollYProgress: p } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  })

  // The hero's words leave first, then the Moon waxes while the mission arrives.
  const heroOpacity = useTransform(p, [0, 0.2], [1, 0])
  const heroY = useTransform(p, [0, 0.2], [0, -48])
  const missionOpacity = useTransform(p, [0.3, 0.46], [0, 1])
  const missionY = useTransform(p, [0.3, 0.46], [28, 0])
  const quarterOpacity = useTransform(p, [0.14, 0.42], [0, 1])
  const gibbousOpacity = useTransform(p, [0.5, 0.82], [0, 1])
  const moonScale = useTransform(p, [0, 1], [1, 0.9])
  const moonX = useTransform(p, [0, 0.5], ['0%', '9%'])
  const heroVisibility = useTransform(heroOpacity, visibleWhen)
  const missionVisibility = useTransform(missionOpacity, visibleWhen)

  return (
    <section
      ref={trackRef}
      className={hero.track}
      data-cta-location="hero"
      aria-labelledby="citizen-hero-title"
    >
      <div className={hero.stage}>
        <motion.div
          className={hero.moon}
          style={pinned ? { scale: moonScale, x: moonX } : undefined}
        >
          <div className={`${hero.moonImg} ${styles.enterPicture}`}>
            <Image
              src={MOON_IMAGES.crescent.src}
              alt="A crescent Moon, its night side faintly lit by light reflected from Earth"
              fill
              priority
              sizes={MOON_SIZES}
              className={hero.moonImg}
            />
            {pinned && (
              <>
                <motion.div className={hero.moonImg} style={{ opacity: quarterOpacity }}>
                  <Image src={MOON_IMAGES.quarter.src} alt="" fill sizes={MOON_SIZES} />
                </motion.div>
                <motion.div className={hero.moonImg} style={{ opacity: gibbousOpacity }}>
                  <Image src={MOON_IMAGES.gibbous.src} alt="" fill sizes={MOON_SIZES} />
                </motion.div>
              </>
            )}
          </div>
        </motion.div>

        <motion.div
          className={`${styles.wrap} ${hero.heroWords}`}
          style={
            pinned ? { opacity: heroOpacity, y: heroY, visibility: heroVisibility } : undefined
          }
        >
          <h1
            id="citizen-hero-title"
            className={`${styles.display} ${styles.enterText} ${hero.h1}`}
            style={{ ['--d' as string]: '80ms' }}
          >
            Your first step to the Moon.
          </h1>
          <p
            className={`${styles.lead} ${styles.enterText} mt-6 md:mt-8`}
            style={{ ['--d' as string]: '180ms', maxWidth: '31ch' }}
          >
            Become a MoonDAO Citizen and help build a permanent home on the Moon. Get your space
            project funded, get paid for your work and compete for seats to space.
          </p>
          <div
            className={`${styles.enterText} mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center md:mt-10`}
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
                <span className="tabular-nums text-[0.9em] opacity-60">
                  {homeFilm.durationLabel}
                </span>
              </button>
            )}
          </div>
          <p
            className={`${hero.priceNote} ${styles.enterText} mt-5`}
            style={{ ['--d' as string]: '300ms' }}
          >
            About ${offer.yearUsd} a year. No auto-renew.
          </p>
        </motion.div>

        <motion.div
          className={hero.mission}
          style={
            pinned
              ? { opacity: missionOpacity, y: missionY, visibility: missionVisibility }
              : undefined
          }
        >
          <div className={styles.wrap}>
            <h2 className={`${styles.heading} ${hero.missionHeading}`}>
              We&apos;re going back to the Moon. This time, to stay.
            </h2>
            <p
              className={`${styles.body} mt-6 text-lg md:mt-8 md:text-xl`}
              style={{ maxWidth: '36ch' }}
            >
              Artemis II flew astronauts around the Moon in April. The next step is a base where
              people live and work. MoonDAO is how anyone can help build it.
            </p>
          </div>
        </motion.div>

        <p className={hero.credit}>{MOON_CREDIT}</p>
      </div>

      <FilmModal open={filmOpen} onClose={() => setFilmOpen(false)} />
    </section>
  )
}
