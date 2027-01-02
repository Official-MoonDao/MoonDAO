import { MAX_BUDGET_USD } from 'const/config'
import { MARKETPLACE_SAVING_ID, VOTE_QUESTION_ID } from 'const/joinBenefits'
import { JOIN_FILM_VIMEO_ID } from 'const/joinPageContent'
import Image from 'next/image'
import { useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from '@/components/home/citizen/Backdrop'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import FilmModal from '@/components/home/citizen/FilmModal'
import { yearPrice } from '@/components/home/citizen/yearPrice'
import j from './JoinPage.module.css'

/** The whole answer on one screen; each line leads to its section. */
export default function BenefitsHero({ offer }: { offer: CitizenOffer }) {
  const [filmOpen, setFilmOpen] = useState(false)
  const benefits = [
    {
      href: '#paid',
      name: 'Get paid for space work',
      detail: 'By sharing in community rewards',
    },
    {
      href: '#pitch',
      name: 'Get your project funded',
      detail: `Pitch for up to $${MAX_BUDGET_USD.toLocaleString('en-US')}`,
    },
    {
      href: '#frank',
      name: 'A chance to go to near space',
      detail: 'Beside Frank White',
    },
    {
      href: '#work',
      name: 'Apply for space-related jobs',
      detail: 'On the MoonDAO jobs board',
    },
    {
      href: `#${MARKETPLACE_SAVING_ID}`,
      name: 'Save money on the Marketplace',
      detail: 'Skip the 10% non-citizen fee',
    },
    {
      href: `#${VOTE_QUESTION_ID}`,
      name: 'Have a say in community decisions',
      detail: offer.mooneyUsd
        ? `About $${offer.mooneyUsd} of the price buys you MOONEY`
        : 'Vote with MOONEY',
    },
  ]

  return (
    <section
      className={`${styles.print} ${j.hero}`}
      data-cta-location="hero"
      aria-labelledby="join-hero-title"
    >
      <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 100%">
        <div className={j.heroShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${j.heroGrid}`}>
        <div className={styles.enterText}>
          <h1 id="join-hero-title" className={`${styles.display} ${j.h1}`}>
            What you get by becoming a Citizen.
          </h1>
          <ul className={j.glance} data-testid="benefits-glance">
            {benefits.map((benefit) => (
              <li key={benefit.href}>
                <a href={benefit.href} className={j.glanceLink}>
                  <span className={j.glanceName}>{benefit.name}</span>
                  <span className={j.glanceDetail}>{benefit.detail}</span>
                </a>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <CitizenButton href={offer.ctaHref} testId="hero-cta">
              {offer.ctaLabel}
            </CitizenButton>
            {JOIN_FILM_VIMEO_ID && (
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
          <p className={j.terms} data-testid="hero-price">
            {yearPrice(offer)}. Never renews by itself.
          </p>
        </div>
        <div className={`${j.crowd} ${styles.enterPicture}`}>
          <Image
            src="/assets/dude-perfect.jpg"
            alt="MoonDAO members hold up a MoonDAO flag in front of a landed Blue Origin rocket"
            fill
            priority
            sizes="(min-width: 1024px) 46vw, 92vw"
          />
        </div>
      </div>
      <FilmModal which="join" open={filmOpen} onClose={() => setFilmOpen(false)} />
    </section>
  )
}
