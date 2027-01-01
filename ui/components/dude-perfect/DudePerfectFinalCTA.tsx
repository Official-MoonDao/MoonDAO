import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import { yearPrice } from '@/components/home/citizen/yearPrice'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'

export default function DudePerfectFinalCTA({ offer }: { offer: CitizenOffer }) {
  return (
    <section data-cta-location="dp_final_cta" className={`${s.section} ${styles.print}`}>
      {/* Earthrise: NASA, Apollo 8 (AS08-14-2383). */}
      <Backdrop src="/assets/home-print/earthrise.webp" focus="60% 60%">
        <div className={c.offerShade} />
      </Backdrop>
      <Reveal className={styles.wrap}>
        <h2 className={styles.heading} style={{ maxWidth: '12ch' }}>
          Coby went to space. What will you do?
        </h2>
        <p className={c.lead}>
          Pitch a project, find work in space, and help take humanity back to the Moon.
        </p>
        <div className={c.cta}>
          <CtaButton href={offer.ctaHref}>{offer.ctaLabel}</CtaButton>
          <CtaButton href="https://moondao.com/discord" target="_blank" variant="quiet">
            Ask us on Discord
          </CtaButton>
        </div>
        {!offer.isCitizen && <p className={c.price}>{yearPrice(offer)}</p>}
      </Reveal>
    </section>
  )
}
