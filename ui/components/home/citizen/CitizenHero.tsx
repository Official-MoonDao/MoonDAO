import { HERO_SCENE } from 'const/citizenHomeContent'
import { HOME_FILM_VIMEO_ID } from 'const/homePageContent'
import Head from 'next/head'
import { useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CitizenButton from './CitizenButton'
import FilmModal from './FilmModal'
import HeroIntro from './HeroIntro'
import { yearPrice } from './yearPrice'
import hero from './CitizenHero.module.css'
import styles from './CitizenHome.module.css'

// Matches the landscape layout in CitizenHero.module.css.
const LANDSCAPE = '(min-width: 768px) and (min-aspect-ratio: 4/5)'
const PORTRAIT = 'not all and (min-width: 768px) and (min-aspect-ratio: 4/5)'
const LAND_SIZES = 'max(100vw, 134vh)'
// React 18 only accepts this in lowercase, and its types only in camel case.
const LOAD_FIRST = { fetchpriority: 'high' } as object

export default function CitizenHero({ offer }: { offer: CitizenOffer }) {
  const [filmOpen, setFilmOpen] = useState(false)

  return (
    <section className={hero.stage} data-cta-location="hero" aria-labelledby="citizen-hero-title">
      <Head>
        <link
          key="hero-land"
          rel="preload"
          as="image"
          media={LANDSCAPE}
          imageSrcSet={HERO_SCENE.landSrcSet}
          imageSizes={LAND_SIZES}
          {...LOAD_FIRST}
        />
        <link
          key="hero-tall"
          rel="preload"
          as="image"
          media={PORTRAIT}
          href={HERO_SCENE.tall}
          {...LOAD_FIRST}
        />
      </Head>
      <div className={hero.scene} data-intro="pending">
        <picture>
          <source media={LANDSCAPE} srcSet={HERO_SCENE.landSrcSet} sizes={LAND_SIZES} />
          {/* next/image cannot swap crops by aspect ratio; these files are pre-sized WebP. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={HERO_SCENE.tall}
            alt="An astronaut on the Moon looks out at Earth as the first light of sunrise comes over the ridge"
            decoding="async"
            className={hero.sceneImg}
            {...LOAD_FIRST}
          />
        </picture>
        <HeroIntro landscape={LANDSCAPE} />
      </div>

      <div className={`${styles.wrap} ${hero.heroWords}`} data-hero-words>
        <div>
          <p className={`${styles.enterText} ${hero.slogan}`}>The Internet&apos;s Space Program</p>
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
            We&apos;re working toward a permanent human presence on the Moon. Help choose the next
            steps, and build them.
          </p>
        </div>
        <div className={`${styles.enterText} ${hero.ask}`} style={{ ['--d' as string]: '260ms' }}>
          <div className={styles.actions}>
            {/* Newcomers see what they get before the checkout. */}
            <CitizenButton href={offer.isCitizen ? offer.ctaHref : '/join'} testId="hero-cta">
              {offer.ctaLabel}
            </CitizenButton>
            {HOME_FILM_VIMEO_ID && (
              <button
                type="button"
                className={styles.ghost}
                onClick={() => setFilmOpen(true)}
                data-testid="hero-film"
              >
                Watch the film
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
                  <path d="M7 4.5v15l13-7.5z" fill="currentColor" />
                </svg>
              </button>
            )}
          </div>
          {!offer.isCitizen && (
            <p className={hero.price} data-testid="hero-price">
              {yearPrice(offer)}. Never renews by itself.
            </p>
          )}
        </div>
      </div>

      <FilmModal open={filmOpen} onClose={() => setFilmOpen(false)} />
    </section>
  )
}
