import { CITIZEN_COUNT_LABEL, MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { HomeOffer } from '@/lib/citizen/freeMonth'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function CloseSection({ offer }: { offer: HomeOffer }) {
  return (
    <section className={s.close} data-cta-location="close" aria-labelledby="close-title">
      <Reveal picture className={s.closeMoon}>
        <Image
          src={MOON_IMAGES.full.src}
          alt="The full Moon"
          fill
          sizes="(min-width: 900px) 78vw, 120vw"
        />
      </Reveal>
      <div className={`${styles.wrap} ${s.closeWords}`}>
        <Reveal>
          <h2 id="close-title" className={`${styles.display} ${s.closeHeading}`}>
            The next piece is yours.
          </h2>
          <p className={`${styles.lead} mt-6`}>
            Join {CITIZEN_COUNT_LABEL} building humanity&apos;s first permanent home on the Moon.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <CitizenButton href={offer.ctaHref} testId="close-cta">
              {offer.ctaLabel}
            </CitizenButton>
            <span className={s.closeNote}>
              {offer.freeMonthNote ? `${offer.freeMonthNote} Then about` : 'About'} ${offer.yearUsd}{' '}
              a year.
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
