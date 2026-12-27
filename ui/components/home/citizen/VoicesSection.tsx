import { CITIZEN_VOICES } from 'const/citizenHomeContent'
import type { VoicePhotos } from '@/lib/home/readVoicePhotos'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import VoicePhoto from './VoicePhoto'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

const VOICES = [CITIZEN_VOICES.rachel, CITIZEN_VOICES.giovanna, CITIZEN_VOICES.titan]

export default function VoicesSection({ photos }: { photos: VoicePhotos }) {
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
        <ul className={s.voices} data-testid="voices">
          {VOICES.map((voice, i) => (
            <Reveal as="li" key={voice.name} picture delay={i * 70}>
              <figure className={s.voice}>
                <figcaption className={s.voiceWho}>
                  <VoicePhoto voice={voice} image={photos[voice.citizenId]} />
                  <span>
                    <span className={s.captionName}>{voice.name}</span>
                    {voice.role}
                  </span>
                </figcaption>
                <blockquote className={s.voiceText}>&ldquo;{voice.quote}&rdquo;</blockquote>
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
