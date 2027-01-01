import { annualPaymentTerms, citizenVotingTerms } from 'const/joinPageContent'
import { forwardRef } from 'react'
import CheckIcon from '@/components/citizenship/CheckIcon'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import CitizenPass from '@/components/home/citizen/CitizenPass'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'

type CitizenOfferCardProps = {
  price: string
  cardCheckoutLive: boolean
  href: string
  benefits: string[]
  /** Artwork behind the offer. */
  art: string
}

/** What a year as a Citizen costs and includes, with the terms next to the button. */
const CitizenOfferCard = forwardRef<HTMLElement, CitizenOfferCardProps>(function CitizenOfferCard(
  { price, cardCheckoutLive, href, benefits, art },
  ref
) {
  return (
    <section
      ref={ref}
      id="offer"
      data-cta-location="paid_landing_offer"
      className={`${s.section} ${styles.print}`}
      aria-labelledby="offer-title"
    >
      <Backdrop src={art} focus="65% 50%">
        <div className={c.offerShade} />
      </Backdrop>
      <div className={`${styles.wrap} ${s.offer}`}>
        <Reveal>
          <h2 id="offer-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            One payment. A year as a Citizen.
          </h2>
          <p className={`${c.price} mt-6`}>{price}</p>
          <div className={c.terms}>
            <p>{annualPaymentTerms}</p>
            <p>{citizenVotingTerms(cardCheckoutLive)}</p>
          </div>
          <div className={c.offerCta}>
            <CtaButton href={href}>Become a Citizen</CtaButton>
          </div>
        </Reveal>
        <Reveal picture delay={80}>
          <CitizenPass>
            <p className={s.passTitle}>MoonDAO Citizen</p>
            <p className={s.passRate}>12-month passport</p>
            <ul className={s.included}>
              {benefits.map((benefit) => (
                <li key={benefit} className={s.includedItem}>
                  <CheckIcon />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </CitizenPass>
        </Reveal>
      </div>
    </section>
  )
})

export default CitizenOfferCard
