import Image from 'next/image'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'

/** Fly with Frank, as one step on the way to joining: its only link is the join button. */
export default function FrankSeat({ href }: { href: string }) {
  return (
    <section
      data-cta-location="paid_landing_frank"
      className={`${s.section} ${styles.print} ${c.dusk}`}
      aria-labelledby="frank-title"
    >
      <div className={styles.wrap}>
        <Reveal picture className="relative">
          <div className="relative">
            <div className={s.frankFrame}>
              <Image
                src="/assets/home-frank-flight.webp"
                alt="Illustration of a white passenger capsule hanging from a clear balloon at sunrise, high above the curve of the Earth"
                fill
                sizes="(min-width: 1440px) 1300px, (min-width: 900px) 100vw, 200vw"
                className={s.frankImg}
              />
            </div>
            {/* Portrait: planetary.org */}
            <Image
              src="/assets/home-voices/frank-white.webp"
              alt="Frank White"
              width={220}
              height={220}
              className={s.frankPortrait}
            />
          </div>
          <div className={s.frankCopy}>
            <h2 id="frank-title" className={`${styles.display} ${s.frankHeading}`}>
              Compete for the seat beside Frank White.
            </h2>
            <p className={`${styles.body} mt-5`}>
              Frank White, author of <em>The Overview Effect</em>, is flying with MoonDAO, and the
              community is working to send a Citizen with him. Citizenship is required to enter the
              competition for that seat.
            </p>
            <div className={s.frankActions}>
              <CtaButton href={href}>Become a Citizen</CtaButton>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
