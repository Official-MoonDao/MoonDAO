import { CITIZEN_COUNT_LABEL, MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function CloseSection({ offer }: { offer: CitizenOffer }) {
  return (
    <section
      className={`${s.close} ${styles.print}`}
      data-cta-location="close"
      aria-labelledby="close-title"
    >
      <Backdrop src="/assets/home-print/close-dusk.webp" focus="50% 100%">
        <div className={s.closeShade} />
      </Backdrop>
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
            {offer.quotedUsd && (
              <span style={{ color: 'var(--ink)' }}>
                About ${offer.quotedUsd} a year at today&apos;s ETH price
              </span>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
