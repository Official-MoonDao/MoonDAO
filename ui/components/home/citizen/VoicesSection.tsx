import { CITIZEN_VOICES } from 'const/citizenHomeContent'
import Image from 'next/image'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

const VOICES = [CITIZEN_VOICES.rachel, CITIZEN_VOICES.giovanna, CITIZEN_VOICES.titan]

export default function VoicesSection() {
  return (
    <section
      className={`${s.section} ${s.voicesGround} ${styles.print}`}
      aria-labelledby="voices-title"
    >
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="voices-title" className={styles.heading} style={{ maxWidth: '12ch' }}>
            You&apos;ll be in good company.
          </h2>
        </Reveal>
        <ul className={s.voices} data-testid="voices" tabIndex={0} aria-label="What Citizens say">
          {VOICES.map((voice, i) => (
            <Reveal as="li" key={voice.name} picture delay={i * 70}>
              <figure className={s.card}>
                <div className={`${s.cardArt} ${s.voiceArt}`}>
                  <Image
                    src={voice.image}
                    alt={voice.name}
                    fill
                    sizes="(min-width: 900px) 30vw, 80vw"
                    className={s.voiceImg}
                  />
                </div>
                <blockquote className={s.cardLead}>&ldquo;{voice.quote}&rdquo;</blockquote>
                <figcaption className={s.cardFoot}>
                  <span className={s.voiceName}>{voice.name}</span>
                  {voice.role}
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </ul>
        <div className="mt-8">
          <CitizenButton href="/network" variant="link">
            Meet the network
          </CitizenButton>
        </div>
      </div>
    </section>
  )
}
