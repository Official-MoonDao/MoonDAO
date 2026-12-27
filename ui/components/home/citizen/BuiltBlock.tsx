import { ALSO_FUNDED, BUILT_STORIES, CITIZEN_VOICES } from 'const/citizenHomeContent'
import Image from 'next/image'
import type { VoicePhotos } from '@/lib/home/readVoicePhotos'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import VoicePhoto from './VoicePhoto'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

/** Real projects the community paid for, shown right after the invitation to pitch one. */
export default function BuiltBlock({ photos }: { photos: VoicePhotos }) {
  const { lakshmi } = CITIZEN_VOICES
  return (
    <div className={s.built} data-testid="built">
      <Reveal>
        <h3 className={styles.heading} style={{ maxWidth: '12ch' }}>
          What the money built.
        </h3>
      </Reveal>
      <div className={s.builtGrid}>
        {BUILT_STORIES.map((story, i) => (
          <Reveal key={story.title} picture delay={i * 70}>
            <article className={s.photo}>
              <div className={`${s.photoBox} ${s.photoWide}`}>
                <Image
                  src={story.image}
                  alt={story.alt}
                  fill
                  sizes="(min-width: 900px) 46vw, 92vw"
                  className={s.photoImg}
                  style={{ objectPosition: story.focus }}
                />
              </div>
              <div className={s.caption}>
                <h4 className={s.captionName}>{story.title}</h4>
                <p className="mt-1">{story.detail}</p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
      <Reveal as="figure" className={s.builtQuote}>
        <VoicePhoto voice={lakshmi} image={photos[lakshmi.citizenId]} />
        <div>
          <blockquote className={s.voiceText}>&ldquo;{lakshmi.quote}&rdquo;</blockquote>
          <figcaption className={s.builtWho}>
            {lakshmi.name}, {lakshmi.role}
          </figcaption>
        </div>
      </Reveal>
      <Reveal>
        <p className={styles.body}>{ALSO_FUNDED}</p>
        <div className="mt-4">
          <CitizenButton href="/projects" variant="link">
            See funded projects
          </CitizenButton>
        </div>
      </Reveal>
    </div>
  )
}
