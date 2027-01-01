import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CheckIcon from '@/components/citizenship/CheckIcon'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import CitizenPass from '@/components/home/citizen/CitizenPass'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import { yearPrice } from '@/components/home/citizen/yearPrice'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'
import CampaignSteps from '@/components/join/CampaignSteps'
import MailingList from '@/components/layout/MailingList'

const STEPS = [
  {
    title: 'Create your Citizen profile',
    body: 'Sign in, then add your name, your photo and what you want to work on.',
  },
  {
    title: 'Activate your 12-month passport',
    body: 'One payment covers 12 months as a Citizen.',
  },
  {
    title: 'Take part',
    body: 'Vote on proposals, apply to citizens-only jobs, pitch your own project, and earn quarterly rewards.',
  },
]

export function HowItWorks() {
  return (
    <CampaignSteps
      title="From fan to Citizen in three steps"
      lead="You don't need a space background."
      steps={STEPS}
      className={c.night}
    />
  )
}

const PERKS = [
  'Get your space project funded in weeks, not years',
  'Apply to citizens-only jobs and paid roles',
  'Earn quarterly rewards for what you contribute',
  'Vote on proposals and help steer the treasury',
  'Eligible for training and spaceflight opportunities',
  'Join a global community of builders, founders and astronauts',
]

export function OfferSection({ offer }: { offer: CitizenOffer }) {
  return (
    <section
      id="join"
      data-cta-location="dp_offer"
      className={`${s.section} ${styles.print}`}
      aria-labelledby="dp-offer-title"
    >
      <Backdrop src="/assets/home-print/rainbow-dusk.webp" focus="70% 50%">
        <div className={c.offerShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.offer}`}>
        <Reveal>
          <h2 id="dp-offer-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            One payment. A year as a Citizen.
          </h2>
          {offer.isCitizen ? (
            <p className={c.lead}>You&apos;re already a Citizen. Thanks for being part of this.</p>
          ) : (
            <>
              <p className={c.price}>
                {yearPrice(offer)}
                {offer.perMonthUsd ? `, or about $${offer.perMonthUsd} a month.` : '.'}
              </p>
              {offer.cardCheckoutLive && (
                <p className={c.terms}>Pay with Apple Pay, Google Pay, or a debit card.</p>
              )}
            </>
          )}
          <div className={c.offerCta}>
            <CtaButton href={offer.ctaHref}>{offer.ctaLabel}</CtaButton>
          </div>
        </Reveal>
        <Reveal picture delay={80}>
          <CitizenPass>
            <p className={s.passTitle}>MoonDAO Citizen</p>
            <p className={s.passRate}>12-month passport</p>
            <ul className={s.included}>
              {PERKS.map((perk) => (
                <li key={perk} className={s.includedItem}>
                  <CheckIcon />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <p className={c.passNote}>
              Your citizenship lasts 12 months and is publicly verifiable.
            </p>
          </CitizenPass>
        </Reveal>
      </div>
    </section>
  )
}

export function StayInTheLoop() {
  return (
    <section className={`${s.section} ${styles.print} ${c.night} ${c.joined}`}>
      <Reveal className={`${styles.wrap} ${c.split}`}>
        <div>
          <h2 className={styles.title}>Not ready yet?</h2>
          <p className={`${styles.body} mt-3`}>
            Get weekly updates and new ways to get involved, by email.
          </p>
        </div>
        <MailingList submitLabel="Subscribe" quietSubmit compact ctaLocation="dp_mailing_list" />
      </Reveal>
    </section>
  )
}
