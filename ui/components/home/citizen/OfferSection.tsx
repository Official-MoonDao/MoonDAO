import { PROJECT_CYCLE } from 'const/config'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import CitizenPass from './CitizenPass'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

const included = (trainingSaving: number | null) => [
  'Pitch for quarterly funding',
  'Submit work for quarterly rewards',
  'Enter the selection to fly beside Frank White',
  'A voice on every proposal',
  'Space jobs across the network',
  trainingSaving ? `Save $${trainingSaving} on spaceflight training` : '10% Marketplace discount',
  'Town Hall every Thursday',
]

const nextSteps = (pitchDeadline: string | null) => [
  { name: 'Say hello', detail: 'Meet everyone at Town Hall, live every Thursday.' },
  {
    name: 'Submit your work',
    detail: 'Send in space work you already do, for a share of the quarterly rewards.',
  },
  {
    name: 'Pitch a project',
    detail: pitchDeadline
      ? `Send it by ${pitchDeadline} for a share of $${PROJECT_CYCLE.budgetUSD.toLocaleString(
          'en-US'
        )}.`
      : 'A new funding round opens every quarter.',
  },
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

export default function OfferSection({
  offer,
  pitchDeadline,
  trainingSaving,
}: {
  offer: CitizenOffer
  pitchDeadline: string | null
  trainingSaving: number | null
}) {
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
          {!offer.quotedUsd && offer.yearEthLabel && (
            <p className={`${styles.lead} mt-6`}>{offer.yearEthLabel} for 12 months.</p>
          )}
          <div className="mt-8">
            <CitizenButton href={offer.ctaHref} testId="offer-cta">
              {offer.ctaLabel}
            </CitizenButton>
          </div>
        </Reveal>

        <Reveal picture delay={80}>
          <CitizenPass>
            <p className={s.passTitle}>MoonDAO Citizen</p>
            <p className={s.passRate}>12 months, one payment</p>
            <ul className={s.included}>
              {included(trainingSaving).map((item) => (
                <li key={item} className={s.includedItem}>
                  <Check />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CitizenPass>
        </Reveal>
      </div>
      <div className={`${styles.wrap} ${s.next}`} data-testid="after-you-join">
        <Reveal>
          <h3 className={styles.title}>After you join</h3>
        </Reveal>
        <Reveal as="ol" className={s.nextSteps} delay={60}>
          {nextSteps(pitchDeadline).map((step, i) => (
            <li key={step.name} className={s.nextStep}>
              <span className={s.nextNumber} aria-hidden>
                {i + 1}
              </span>
              <div>
                <p className={s.nextName}>{step.name}</p>
                <p className={s.nextDetail}>{step.detail}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
