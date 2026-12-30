import { BUILT_STORIES, CITIZEN_VOICES } from 'const/citizenHomeContent'
import Image from 'next/image'
import { MEMBER_APPROVED_USD } from '@/lib/home/homeTotals'
import CitizenButton from './CitizenButton'
import Reveal from './Reveal'
import VoicePhoto from './VoicePhoto'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

/** Real projects the community paid for, shown right after the invitation to pitch one. */
export default function BuiltBlock() {
  const { lakshmi } = CITIZEN_VOICES
  return (
    <div className={s.built} data-testid="built">
      <Reveal>
        <h3 className={styles.heading} style={{ maxWidth: '12ch' }}>
          Projects our members funded.
        </h3>
        <p className={`${styles.body} mt-4`}>
          Members have approved ${MEMBER_APPROVED_USD / 1_000_000}M+ for projects and contributors.
        </p>
      </Reveal>
      <div className={s.builtGrid}>
        {BUILT_STORIES.map((story, i) => (
          <Reveal key={story.title} picture delay={i * 70}>
            <article className={s.card}>
              <div className={`${s.cardArt} ${s.builtArt}`}>
                <Image
                  src={story.image}
                  alt={story.alt}
                  fill
                  sizes="(min-width: 900px) 46vw, 92vw"
                  className={s.builtImg}
                  style={{ objectPosition: story.focus }}
                />
              </div>
              <h4 className={s.cardLead}>{story.title}</h4>
              <p className={s.cardFoot}>{story.detail}</p>
            </article>
          </Reveal>
        ))}
      </div>
      <Reveal as="figure" className={s.builtQuote}>
        <VoicePhoto voice={lakshmi} />
        <div>
          <blockquote className={s.voiceText}>&ldquo;{lakshmi.quote}&rdquo;</blockquote>
          <figcaption className={s.builtWho}>
            {lakshmi.name}, {lakshmi.role}
          </figcaption>
        </div>
      </Reveal>
      <Reveal>
        <CitizenButton href="/projects" variant="link">
          See funded projects
        </CitizenButton>
      </Reveal>
    </div>
  )
}
