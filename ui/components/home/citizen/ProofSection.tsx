import { PROOF_QUOTE } from 'const/citizenHomeContent'
import Image from 'next/image'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function ProofSection() {
  return (
    <section className={s.section} aria-labelledby="proof-title">
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="proof-title" className={styles.heading} style={{ maxWidth: '14ch' }}>
            Together, we&apos;ve already bought two seats to space.
          </h2>
          <p className={`${styles.body} mt-6 md:mt-8 md:text-lg`}>
            MoonDAO raised the money and flew two people who had never been: one picked by community
            vote, the other in a public sweepstakes. They joined the astronauts who were already
            part of the network.
          </p>
        </Reveal>

        <div className={s.proofGrid}>
          <Reveal picture className={s.proofWide}>
            <figure className={`${s.photo} ${s.photoWide}`}>
              <Image
                src="/home/MoonDAO-New-Shepard.jpg"
                alt="MoonDAO members with a MoonDAO banner in front of Blue Origin's New Shepard booster"
                fill
                sizes="(min-width: 900px) 66vw, 100vw"
                className={s.photoImg}
                style={{ objectPosition: '50% 60%' }}
              />
              <figcaption className={s.caption}>
                <span className={s.captionName}>West Texas, August 2022</span>
                The community at the launch site for Blue Origin NS-22.
              </figcaption>
            </figure>
          </Reveal>
          <Reveal picture delay={70} className={s.proofNarrow}>
            <figure className={`${s.photo} ${s.photoPortrait}`}>
              <Image
                src="/assets/astronaut-coby.png"
                alt="Coby Cotton in his Blue Origin flight suit"
                fill
                sizes="(min-width: 900px) 33vw, 100vw"
                className={s.photoImg}
                style={{ objectPosition: '50% 30%' }}
              />
              <figcaption className={s.caption}>
                <span className={s.captionName}>Coby Cotton</span>
                Flew on NS-22 in 2022, chosen by community vote.
              </figcaption>
            </figure>
          </Reveal>
          <Reveal picture className={s.proofNarrow}>
            <figure className={`${s.photo} ${s.photoPortrait}`}>
              <Image
                src="/assets/eiman-jahangir.png"
                alt="Dr. Eiman Jahangir in a MoonDAO shirt"
                fill
                sizes="(min-width: 900px) 33vw, 100vw"
                className={s.photoImg}
                style={{ objectPosition: '50% 15%' }}
              />
              <figcaption className={s.caption}>
                <span className={s.captionName}>Dr. Eiman Jahangir</span>
                Flew with Blue Origin in 2024, the second person MoonDAO sent to space.
              </figcaption>
            </figure>
          </Reveal>
          <Reveal picture delay={70} className={s.proofWide}>
            <figure className={`${s.photo} ${s.photoWide}`}>
              <Image
                src="/zero-g-image.jpg"
                alt="MoonDAO flyers in flight suits with a MoonDAO banner in front of a Zero-G aircraft"
                fill
                sizes="(min-width: 900px) 66vw, 100vw"
                className={s.photoImg}
                style={{ objectPosition: '50% 62%' }}
              />
              <figcaption className={s.caption}>
                <span className={s.captionName}>Zero-G flight, 2024</span>
                Citizens floated with three astronauts on board.
              </figcaption>
            </figure>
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
