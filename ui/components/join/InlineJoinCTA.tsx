import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import CtaButton from '@/components/home/landing/CtaButton'
import c from './Campaign.module.css'

type InlineJoinCTAProps = {
  headline: string
  subtext?: string
  ctaLocation?: string
}

/** One last "Become a Citizen" at the end of a page. */
export default function InlineJoinCTA({
  headline,
  subtext,
  ctaLocation = 'join',
}: InlineJoinCTAProps) {
  return (
    <section
      data-cta-location={ctaLocation}
      className={`${styles.print} ${c.night} pb-24 md:pb-32`}
    >
      <Reveal className={`${styles.wrap} ${c.closing}`}>
        <h2 className={styles.title}>{headline}</h2>
        {subtext && <p className={styles.body}>{subtext}</p>}
        <CtaButton href="/citizen">Become a Citizen</CtaButton>
      </Reveal>
    </section>
  )
}
