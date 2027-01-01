import { JOIN_FILM_VIMEO_ID, joinFilm } from 'const/joinPageContent'
import useTranslation from 'next-translate/useTranslation'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import { formatCountStat } from '@/lib/stats/publicFigures'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import { yearPrice } from '@/components/home/citizen/yearPrice'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'
import CampaignStats from '@/components/join/CampaignStats'
import FilmPlayer from '@/components/layout/FilmPlayer'

type DudePerfectHeroProps = {
  offer: CitizenOffer
  citizenCount: number
}

export default function DudePerfectHero({ offer, citizenCount }: DudePerfectHeroProps) {
  const { t } = useTranslation('common')

  return (
    <>
      <section
        id="dp-hero"
        data-cta-location="dp_hero"
        className={`${styles.print} ${c.hero}`}
        aria-labelledby="dp-title"
      >
        <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 100%" priority>
          <div className={c.heroShade} />
        </Backdrop>
        <div className={`${styles.wrap} ${c.heroGrid}`}>
          <div className={styles.enterText}>
            <h1 id="dp-title" className={`${styles.display} ${c.h1} ${c.h1Long}`}>
              You watched Coby go to space. Now help humanity get to the Moon to stay.
            </h1>
            <p className={c.lead}>
              MoonDAO is the internet&apos;s space program. Our community voted to send Coby Cotton
              to space on Blue Origin, then sent a second astronaut after him. Citizens fund
              missions, train for flight, and vote on what we do next.
            </p>
            <div className={c.cta}>
              <CtaButton href={offer.ctaHref}>{offer.ctaLabel}</CtaButton>
              <CtaButton href="#the-story" variant="quiet">
                Read the story
              </CtaButton>
            </div>
            {!offer.isCitizen && (
              <>
                <p className={c.price}>{yearPrice(offer)}</p>
                {offer.cardCheckoutLive && (
                  <p className={c.terms}>Apple Pay, Google Pay and cards accepted.</p>
                )}
              </>
            )}
          </div>

          {JOIN_FILM_VIMEO_ID && (
            <div className={`${styles.enterPicture} ${c.film}`}>
              <FilmPlayer
                vimeoId={JOIN_FILM_VIMEO_ID}
                film={joinFilm}
                playLabel={t('joinFilmPlay')}
                eventPrefix="dp_join_film"
                endCard={{
                  title: t('joinFilmEndTitle'),
                  ctaLabel: t('joinFilmEndCta'),
                  ctaHref: offer.ctaHref,
                  replayLabel: t('filmReplay'),
                }}
              />
            </div>
          )}
        </div>
      </section>

      <CampaignStats
        stats={[
          { value: formatCountStat(citizenCount, '', '+'), label: 'Citizens worldwide' },
          { value: '$8M+', label: 'Raised by our community' },
          { value: '100+', label: 'Projects funded' },
          { value: '2', label: 'Astronauts launched' },
        ]}
      />
    </>
  )
}
