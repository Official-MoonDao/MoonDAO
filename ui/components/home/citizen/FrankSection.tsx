import Image from 'next/image'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function FrankSection({
  offer,
  citizenCount,
}: {
  offer: CitizenOffer
  citizenCount: number
}) {
  return (
    <section
      className={`${s.section} ${s.frankGround} ${styles.print}`}
      data-cta-location="frank"
      aria-labelledby="frank-title"
    >
      <div className={styles.wrap}>
        <Reveal picture>
          <div className="relative">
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
                Win the seat beside Frank White.
              </h2>
              <p className={`${styles.body} mt-5`}>
                Frank named the Overview Effect, the shift astronauts feel when they see Earth from
                space. Now he gets to see it himself. The seat beside him goes to a Citizen, and
                there are only {citizenCount} of us.
              </p>
              <ul className={s.facts}>
                <li className={s.fact}>$170K+ raised</li>
                <li className={s.fact}>About 25 km up</li>
                <li className={s.fact}>3 hours at the top</li>
              </ul>
              <div className={s.frankActions}>
                {!offer.isCitizen && (
                  <CitizenButton href={offer.ctaHref} testId="frank-cta">
                    Become a Citizen to enter
                  </CitizenButton>
                )}
                <CitizenButton
                  href="/updates/frank-white-seat-to-near-space#how-the-community-picks-franks-seatmate"
                  variant="link"
                >
                  How the seat is chosen
                </CitizenButton>
                <CitizenButton href="/mission/4" variant="link">
                  Back the flight
                </CitizenButton>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
