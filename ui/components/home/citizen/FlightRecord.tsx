import { CREW_FLIGHTS, EARLIER_STEPS, groundRecord, MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import Link from 'next/link'
import type { HomeTotals } from '@/lib/home/homeTotals'
import CitizenButton, { Arrow } from './CitizenButton'
import CountUp from './CountUp'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import f from './FlightRecord.module.css'

/** What MoonDAO has already done, strongest first. */
export default function FlightRecord({ ctaHref, totals }: { ctaHref: string; totals: HomeTotals }) {
  return (
    <section
      className={`${f.sky} ${styles.print}`}
      data-cta-location="achievements"
      aria-labelledby="record-title"
    >
      <div className={f.moon} aria-hidden>
        <Image src={MOON_IMAGES.full.src} alt="" fill sizes="(min-width: 900px) 60vw, 130vw" />
      </div>
      <div className={styles.wrap}>
        <Reveal className={f.intro}>
          <h2 id="record-title" className={`${styles.display} ${f.title}`}>
            The steps we&apos;ve taken so far.
          </h2>
          <p className={`${styles.lead} mt-5`}>Everything here has already happened.</p>
        </Reveal>

        <article className={f.crew} data-testid="crew-flights">
          <Reveal>
            <p className={`${styles.figure} ${f.altitude}`}>
              <CountUp value={CREW_FLIGHTS.altitudeKm} />
              <span className={f.unit}> km up</span>
            </p>
            <h3 className={`${styles.title} ${f.stopTitle}`}>{CREW_FLIGHTS.title}</h3>
            <p className={`${styles.body} mt-3`}>{CREW_FLIGHTS.detail}</p>
            <div className="mt-4">
              <CitizenButton href={CREW_FLIGHTS.href} variant="link">
                {CREW_FLIGHTS.linkLabel}
              </CitizenButton>
            </div>
            <div className={f.reach} data-testid="flight-reach">
              <p className={`${styles.figure} ${f.reachFigure}`}>
                <CountUp value={CREW_FLIGHTS.reach.value} suffix={CREW_FLIGHTS.reach.suffix} />
              </p>
              <p className={`${styles.body} mt-2`}>{CREW_FLIGHTS.reach.label}</p>
              <div className="mt-2">
                <CitizenButton href={CREW_FLIGHTS.reach.href} variant="link">
                  {CREW_FLIGHTS.reach.linkLabel}
                </CitizenButton>
              </div>
            </div>
          </Reveal>
          <Reveal picture delay={90} className={f.print}>
            {CREW_FLIGHTS.photos.map((photo) => (
              <div key={photo.src} className={f.photo}>
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(min-width: 900px) 46vw, 92vw"
                  className="object-cover"
                  style={{ objectPosition: photo.focus }}
                />
              </div>
            ))}
          </Reveal>
        </article>

        <Reveal as="ul" picture className={f.steps} data-testid="earlier-steps">
          {EARLIER_STEPS.map((step) => (
            <li key={step.title}>
              <Link href={step.href} className={f.step}>
                <span className={f.stepPhoto}>
                  <Image
                    src={step.image}
                    alt={step.alt}
                    fill
                    sizes="(min-width: 900px) 18vw, 34vw"
                    className="object-cover"
                    style={{ objectPosition: step.focus }}
                  />
                </span>
                <span className={f.stepWords}>
                  <span className={f.stepTitle}>{step.title}</span>
                  <span className={f.stepDetail}>{step.detail}</span>
                  <Arrow className={f.stepArrow} />
                </span>
              </Link>
            </li>
          ))}
        </Reveal>

        <div className={f.ground}>
          <Reveal>
            <h3 className={`${styles.title} ${f.stopTitle}`}>And on the ground.</h3>
          </Reveal>
          <Reveal as="dl" className={f.figures} data-testid="ground-record">
            {groundRecord(totals).map((item) => (
              <div key={item.label} className={f.cell}>
                <dt className={f.label}>{item.label}</dt>
                <dd className={`${styles.figure} ${f.value}`}>
                  <CountUp value={item.value} prefix={item.prefix} suffix={item.suffix} />
                </dd>
              </div>
            ))}
          </Reveal>
          <Reveal className={f.close}>
            <CitizenButton href={ctaHref} testId="achievements-cta">
              Help us do more
            </CitizenButton>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
