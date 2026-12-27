import { MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { HomeOffer } from '@/lib/citizen/freeMonth'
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

export default function OfferSection({ offer }: { offer: HomeOffer }) {
  return (
    <section
      id="become-a-citizen"
      className={s.section}
      data-cta-location="offer"
      aria-labelledby="offer-title"
    >
      <div className={`${styles.wrap} ${s.offer}`}>
        <Reveal>
          <h2 id="offer-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            {offer.freeMonthOpen
              ? 'Try it free for a month.'
              : `A year as a Citizen costs about $${offer.yearUsd}.`}
          </h2>
          <p className={`${styles.body} mt-6 md:text-lg`}>
            {offer.freeMonthOpen
              ? `After that, a year is about $${offer.yearUsd}. Pay once with a card where supported, or with ETH. Nothing renews on its own.`
              : 'Pay once with a card where supported, or with ETH. Citizenship lasts 12 months and does not renew on its own.'}
          </p>
          <div className="mt-8">
            <CitizenButton href={offer.ctaHref} testId="offer-cta">
              {offer.ctaLabel}
            </CitizenButton>
          </div>
          {offer.freeMonthNote && <p className={s.freeNote}>{offer.freeMonthNote}</p>}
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
            <p className={`${styles.figure} ${s.passPrice}`}>
              ${offer.yearUsd}
              <span className={s.passPer}>a year</span>
            </p>
            <p className={s.passRate}>
              {offer.yearEth
                ? `${Number(offer.yearEth.toFixed(4))} ETH at today's rate`
                : 'Priced in ETH, shown at the current rate'}
            </p>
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
