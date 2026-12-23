import { HERO_SCENES } from 'const/citizenHomeContent'
import { HOME_FILM_VIMEO_ID } from 'const/homePageContent'
import { motion, useScroll, useTransform } from 'framer-motion'
import Head from 'next/head'
import { useRef, useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CitizenButton from './CitizenButton'
import FilmModal from './FilmModal'
import usePinnedMotion from './usePinnedMotion'
import hero from './CitizenHero.module.css'
import styles from './CitizenHome.module.css'

// Matches the landscape layout in CitizenHero.module.css.
const LANDSCAPE = '(min-width: 768px) and (min-aspect-ratio: 4/5)'
const PORTRAIT = 'not all and (min-width: 768px) and (min-aspect-ratio: 4/5)'
const LAND_SIZES = 'max(100vw, 134vh)'

type Scene = (typeof HERO_SCENES)[keyof typeof HERO_SCENES]

function ScenePicture({ scene, alt, lazy }: { scene: Scene; alt: string; lazy?: boolean }) {
  return (
    <picture>
      <source media={LANDSCAPE} srcSet={scene.landSrcSet} sizes={LAND_SIZES} />
      {/* next/image cannot swap crops by aspect ratio; these files are pre-sized WebP. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={scene.tall}
        alt={alt}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        className={hero.sceneImg}
      />
    </picture>
  )
}

function visibleWhen(opacity: number) {
  return opacity < 0.02 ? 'hidden' : 'visible'
}

export default function CitizenHero({ offer }: { offer: CitizenOffer }) {
  const trackRef = useRef<HTMLElement>(null)
  const pinned = usePinnedMotion()
  const [filmOpen, setFilmOpen] = useState(false)

  const { scrollYProgress: p } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  })

  // The words leave, the base appears on the empty plain, then the mission lands.
  // Ranges span 0 to 1 because native scroll timelines drift back to the starting
  // value after a last keyframe that stops short of the end.
  const heroOpacity = useTransform(p, [0, 0.04, 0.24, 1], [1, 1, 0, 0])
  const heroY = useTransform(p, [0, 0.04, 0.24, 1], [0, 0, -40, -40])
  const baseOpacity = useTransform(p, [0, 0.2, 0.55, 1], [0, 0, 1, 1])
  const missionOpacity = useTransform(p, [0, 0.42, 0.6, 1], [0, 0, 1, 1])
  const missionY = useTransform(p, [0, 0.42, 0.6, 1], [28, 28, 0, 0])
  const sceneScale = useTransform(p, [0, 1], [1, 1.07])
  const heroVisibility = useTransform(heroOpacity, visibleWhen)
  const missionVisibility = useTransform(missionOpacity, visibleWhen)

  return (
    <section
      ref={trackRef}
      className={hero.track}
      data-cta-location="hero"
      aria-labelledby="citizen-hero-title"
    >
      <Head>
        <link
          key="hero-land"
          rel="preload"
          as="image"
          media={LANDSCAPE}
          imageSrcSet={HERO_SCENES.arrival.landSrcSet}
          imageSizes={LAND_SIZES}
        />
        <link
          key="hero-tall"
          rel="preload"
          as="image"
          media={PORTRAIT}
          href={HERO_SCENES.arrival.tall}
        />
      </Head>
      <div className={hero.stage}>
        <motion.div className={hero.scene} style={pinned ? { scale: sceneScale } : undefined}>
          <div className={`${hero.layer} ${styles.enterPicture}`}>
            <ScenePicture
              scene={HERO_SCENES.arrival}
              alt="An astronaut on the Moon looks out over an empty plain, with Earth in the black sky"
            />
          </div>
          {pinned && (
            <motion.div
              className={hero.layer}
              style={{ opacity: baseOpacity }}
              data-testid="hero-base"
            >
              <ScenePicture scene={HERO_SCENES.base} alt="" />
            </motion.div>
          )}
        </motion.div>

        <motion.div
          className={`${styles.wrap} ${hero.heroWords}`}
          style={
            pinned ? { opacity: heroOpacity, y: heroY, visibility: heroVisibility } : undefined
          }
        >
          <div>
            <h1
              id="citizen-hero-title"
              className={`${styles.display} ${styles.enterText} ${hero.h1}`}
              style={{ ['--d' as string]: '80ms' }}
            >
              Your first step to the Moon.
            </h1>
            <p
              className={`${styles.lead} ${styles.enterText} ${hero.sub}`}
              style={{ ['--d' as string]: '180ms' }}
            >
              Join MoonDAO and help build a home there.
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
          </div>
        </motion.div>

        <motion.div
          className={hero.mission}
          data-testid="hero-mission"
          style={
            pinned
              ? { opacity: missionOpacity, y: missionY, visibility: missionVisibility }
              : undefined
          }
        >
          <div className={hero.missionPicture}>
            <ScenePicture
              scene={HERO_SCENES.base}
              alt="The same plain with a small lunar base: habitats, solar panels, a lander and a rover"
              lazy
            />
          </div>
          <div className={`${styles.wrap} ${hero.missionWords}`}>
            <h2 className={`${styles.heading} ${hero.missionHeading}`}>
              We&apos;re going back to the Moon. This time, to stay.
            </h2>
            <p className={`${styles.lead} ${hero.sub}`}>
              Next comes a base where people live and work. Anyone can help build it.
            </p>
          </div>
        </motion.div>

        <p className={hero.credit}>Artist&apos;s concept</p>
      </div>

      <FilmModal open={filmOpen} onClose={() => setFilmOpen(false)} />
    </section>
  )
}
