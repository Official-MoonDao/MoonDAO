import { FLIGHT_RECORD, groundRecord, MOON_IMAGES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { HomeTotals } from '@/lib/home/homeTotals'
import CitizenButton from './CitizenButton'
import CountUp from './CountUp'
import Reveal from './Reveal'
import WhyDao from './WhyDao'
import styles from './CitizenHome.module.css'
import f from './FlightRecord.module.css'

/** What MoonDAO has done, placed at the altitude it happened, from the Moon to the ground. */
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
            Our track record, by altitude.
          </h2>
          <p className={`${styles.lead} mt-5`}>Everything here has already happened, except one.</p>
        </Reveal>

        <ol className={f.descent}>
          {FLIGHT_RECORD.map((stop) => (
            <li
              key={stop.title}
              className={f.stop}
              data-next={stop.upNext}
              data-testid="record-stop"
            >
              <Reveal className={f.reading}>
                <p className={`${styles.figure} ${f.altitude}`}>
                  <CountUp value={stop.altitudeKm} />
                  <span className={f.unit}> km up</span>
                </p>
                {stop.upNext && <p className={f.upNext}>Up next</p>}
                <h3 className={`${styles.title} ${f.stopTitle}`}>{stop.title}</h3>
                <p className={`${styles.body} mt-3`}>{stop.detail}</p>
                <div className="mt-4">
                  <CitizenButton href={stop.href} variant="link">
                    {stop.linkLabel}
                  </CitizenButton>
                </div>
                {stop.reach && (
                  <div className={f.reach} data-testid="flight-reach">
                    <p className={`${styles.figure} ${f.reachFigure}`}>
                      <CountUp value={stop.reach.value} suffix={stop.reach.suffix} />
                    </p>
                    <p className={`${styles.body} mt-2`}>{stop.reach.label}</p>
                    <div className="mt-2">
                      <CitizenButton href={stop.reach.href} variant="link">
                        {stop.reach.linkLabel}
                      </CitizenButton>
                    </div>
                  </div>
                )}
              </Reveal>
              {stop.photos && (
                <Reveal picture delay={90} className={f.print}>
                  {stop.photos.map((photo) => (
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
              )}
            </li>
          ))}
        </ol>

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
          <WhyDao />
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
