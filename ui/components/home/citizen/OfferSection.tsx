import { MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

const INCLUDED = [
  'Pitch your project for quarterly funding',
  'Submit your work for quarterly rewards',
  'Enter the selection to fly beside Frank White',
  'Application details for jobs across the network',
  'Marketplace at list price',
  'Town Hall with astronauts, every Thursday',
]

function Check() {
  return (
    <svg className={s.check} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function OfferSection({ offer }: { offer: CitizenOffer }) {
  return (
    <section
      id="become-a-citizen"
      className={`${s.section} ${styles.print}`}
      data-cta-location="offer"
      aria-labelledby="offer-title"
    >
      <Backdrop src="/assets/home-print/rainbow.webp" focus="70% 50%">
        <div className={s.offerShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.offer}`}>
        <Reveal>
          <h2 id="offer-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            {offer.quotedUsd
              ? `A year as a Citizen is about $${offer.quotedUsd} today.`
              : 'One payment. A year as a Citizen.'}
          </h2>
          <p className={`${styles.body} mt-6 md:text-lg`}>
            The price is set in ETH{offer.yearEthLabel ? ` (${offer.yearEthLabel})` : ''}, so the
            dollar amount moves with the market. Checkout shows the current price before you pay.
          </p>
          <p className={`${styles.body} mt-4 md:text-lg`}>
            Pay once with a card where supported, or with ETH. Citizenship lasts 12 months and does
            not renew on its own.
          </p>
          <div className="mt-8">
            <CitizenButton href={offer.ctaHref} testId="offer-cta">
              {offer.ctaLabel}
            </CitizenButton>
          </div>
          <p className={s.fineNote}>
            Citizenship does not include a flight or guarantee a grant. Voting needs locked MOONEY.
            Not yet available in the European Union or the United Kingdom.
          </p>
        </Reveal>

        <Reveal picture delay={80}>
          <div className={s.pass} data-testid="citizen-pass">
            <div className={s.passMoon}>
              <Image src={MOON_IMAGES.gibbous.sm} alt="" fill sizes="320px" />
            </div>
            <div className={s.passHead}>
              <p className={s.passTitle}>MoonDAO Citizen</p>
            </div>
            <p className={s.passTerm}>12 months</p>
            {offer.quotedUsd ? (
              <>
                <p className={`${styles.figure} ${s.passPrice}`}>
                  <span className={s.passAbout}>About </span>${offer.quotedUsd}
                </p>
                <p className={s.passRate}>
                  a year, at today&apos;s ETH price
                  {offer.yearEthLabel && <span>Set at {offer.yearEthLabel}</span>}
                </p>
              </>
            ) : (
              <>
                <p className={`${styles.figure} ${s.passPriceEth}`}>
                  {offer.yearEthLabel ?? 'Priced in ETH'}
                </p>
                <p className={s.passRate}>
                  {offer.yearEthLabel ? 'a year. ' : ''}Checkout shows today&apos;s dollar price.
                </p>
              </>
            )}
            <ul className={s.included}>
              {INCLUDED.map((item) => (
                <li key={item} className={s.includedItem}>
                  <Check />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
