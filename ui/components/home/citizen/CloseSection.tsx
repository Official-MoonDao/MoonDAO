import { COUNTRY_COUNT, FREE_MONTH_HREF, MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from './Backdrop'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function CloseSection({
  offer,
  citizenCount,
}: {
  offer: CitizenOffer
  citizenCount: number
}) {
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
            Join {citizenCount} Citizens in {COUNTRY_COUNT} countries building humanity&apos;s first
            permanent home on the Moon.
          </p>
          <div className={`${styles.actions} mt-8`}>
            <CitizenButton href={offer.ctaHref} testId="close-cta">
              {offer.ctaLabel}
            </CitizenButton>
            <CitizenButton href={FREE_MONTH_HREF} variant="ghost">
              Try a month free
            </CitizenButton>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
