import {
  CREW_FLIGHTS,
  EARLIER_STEPS,
  FLYER_QUOTE,
  groundRecord,
  MOON_IMAGES,
} from 'const/citizenHomeContent'
import Image from 'next/image'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import type { HomeTotals } from '@/lib/home/homeTotals'
import CitizenButton from './CitizenButton'
import CountUp from './CountUp'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import f from './FlightRecord.module.css'

/** What MoonDAO has already done, strongest first. */
export default function FlightRecord({
  offer,
  totals,
}: {
  offer: CitizenOffer
  totals: HomeTotals
}) {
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
        </Reveal>

        <article className={f.crew} data-testid="crew-flights">
          <Reveal>
            <p className={`${styles.figure} ${f.altitude}`}>
              <CountUp value={CREW_FLIGHTS.altitudeKm} />
              <span className={f.unit}> km up</span>
            </p>
            <h3 className={`${styles.title} ${f.stopTitle}`}>{CREW_FLIGHTS.title}</h3>
            <p className={`${styles.body} mt-3`}>{CREW_FLIGHTS.detail}</p>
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

        <Reveal as="figure" className={f.quote} data-testid="flyer-quote">
          <blockquote className={f.quoteText}>&ldquo;{FLYER_QUOTE.text}&rdquo;</blockquote>
          <figcaption className={f.quoteWho}>
            <span className={f.quoteName}>{FLYER_QUOTE.name}</span>
            {FLYER_QUOTE.role}
          </figcaption>
        </Reveal>

        <Reveal as="ul" picture className={f.steps} data-testid="earlier-steps">
          {EARLIER_STEPS.map((step) => (
            <li key={step.title} className={f.step}>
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
              </span>
            </li>
          ))}
        </Reveal>

        <div className={f.ground}>
          <Reveal picture className={f.crowd}>
            <Image
              src="/home/MoonDAO-New-Shepard.jpg"
              alt="MoonDAO members hold a MoonDAO flag in front of Blue Origin's New Shepard booster in West Texas"
              fill
              sizes="(min-width: 900px) 56vw, 92vw"
              className="object-cover"
            />
          </Reveal>
          <div>
            <Reveal>
              <h3 className={`${styles.title} ${f.groundTitle}`}>And on the ground.</h3>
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
              <CitizenButton href={offer.ctaHref} testId="achievements-cta">
                {offer.ctaLabel}
              </CitizenButton>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
