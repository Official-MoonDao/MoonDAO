import { FLIGHT_VIDEO, PROOF_QUOTE } from 'const/citizenHomeContent'
import Image from 'next/image'
import CitizenButton from './CitizenButton'
import CountUp from './CountUp'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function ProofSection() {
  return (
    <section
      className={`${s.section} ${s.proofGround} ${styles.print}`}
      aria-labelledby="proof-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="proof-title" className={styles.heading} style={{ maxWidth: '14ch' }}>
            Meet the two people we flew.
          </h2>
          <p className={`${styles.body} mt-6 md:mt-8 md:text-lg`}>
            Neither had been to space before.
          </p>
        </Reveal>

        <div className={s.proofGrid}>
          <Reveal picture className={s.proofWide}>
            <figure className={s.photo}>
              <div className={`${s.photoBox} ${s.photoWide}`}>
                <Image
                  src="/home/MoonDAO-New-Shepard.jpg"
                  alt="MoonDAO members with a MoonDAO banner in front of Blue Origin's New Shepard booster"
                  fill
                  sizes="(min-width: 900px) 50vw, 100vw"
                  className={s.photoImg}
                  style={{ objectPosition: '50% 60%' }}
                />
              </div>
              <figcaption className={s.caption}>
                <span className={s.captionName}>West Texas, August 2022</span>
                The community at the launch site.
              </figcaption>
            </figure>
          </Reveal>
          <Reveal picture delay={70}>
            <figure className={s.photo}>
              <div className={`${s.photoBox} ${s.photoPortrait}`}>
                <Image
                  src="/assets/astronaut-coby.png"
                  alt="Coby Cotton in his Blue Origin flight suit"
                  fill
                  sizes="(min-width: 900px) 25vw, 50vw"
                  className={s.photoImg}
                  style={{ objectPosition: '50% 30%' }}
                />
              </div>
              <figcaption className={s.caption}>
                <span className={s.captionName}>Coby Cotton</span>
                Chosen by community vote.
              </figcaption>
            </figure>
          </Reveal>
          <Reveal picture>
            <figure className={s.photo}>
              <div className={`${s.photoBox} ${s.photoPortrait}`}>
                <Image
                  src="/assets/eiman-jahangir.png"
                  alt="Dr. Eiman Jahangir in a MoonDAO shirt"
                  fill
                  sizes="(min-width: 900px) 25vw, 50vw"
                  className={s.photoImg}
                  style={{ objectPosition: '50% 15%' }}
                />
              </div>
              <figcaption className={s.caption}>
                <span className={s.captionName}>Dr. Eiman Jahangir</span>
                Chosen in a public sweepstakes.
              </figcaption>
            </figure>
          </Reveal>
        </div>

        <Reveal className={s.reach} data-testid="flight-reach">
          <p className={`${styles.figure} ${s.reachFigure}`}>
            <CountUp value={FLIGHT_VIDEO.views} suffix="M+" />
          </p>
          <div>
            <p className={styles.lead}>
              views of Coby&apos;s flight on Dude Perfect&apos;s YouTube channel.
            </p>
            <div className="mt-3">
              <CitizenButton href={FLIGHT_VIDEO.href} variant="link">
                Watch the flight
              </CitizenButton>
            </div>
          </div>
        </Reveal>

        <div className={s.zeroG} data-testid="zero-g">
          <Reveal>
            <h3 className={styles.heading} style={{ maxWidth: '13ch' }}>
              And we chartered a whole <span className="whitespace-nowrap">Zero-G</span> flight.
            </h3>
          </Reveal>
          <Reveal picture delay={70} className={s.zeroGPhoto}>
            <Image
              src="/zero-g-image.jpg"
              alt="Flyers in blue flight suits give a thumbs up with a MoonDAO banner in front of the Zero-G plane"
              fill
              sizes="(min-width: 1400px) 1320px, 100vw"
              className={s.photoImg}
              style={{ objectPosition: '50% 58%' }}
            />
          </Reveal>
          <Reveal className={s.zeroGFacts}>
            <p className={styles.lead}>
              In February 2024 the community floated over Florida&apos;s Space Coast.
            </p>
            <p className={styles.body}>
              Three astronauts came along: Apollo 16 moonwalker Charlie Duke, Doug Hurley and Nicole
              Stott. MoonDAO funded and organized the flight with Space for a Better World.
            </p>
          </Reveal>
        </div>

        <Reveal as="figure" className={s.proofQuote}>
          <blockquote className={s.proofQuoteText}>&ldquo;{PROOF_QUOTE.text}&rdquo;</blockquote>
          <figcaption className={s.proofQuoteWho}>
            {PROOF_QUOTE.name}, {PROOF_QUOTE.role}
          </figcaption>
        </Reveal>
      </div>
    </section>
  )
}
