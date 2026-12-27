import { PROOF_PHOTOS, PROOF_QUOTE } from 'const/citizenHomeContent'
import Image from 'next/image'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

export default function ProofSection() {
  return (
    <section className={s.section} aria-labelledby="proof-title">
      <div className={styles.wrap}>
        <Reveal>
          <h2 id="proof-title" className={styles.heading} style={{ maxWidth: '24ch' }}>
            We&apos;ve sent two people to space and our constitution to the Moon.
          </h2>
        </Reveal>

        <ul className={s.proofGrid}>
          {PROOF_PHOTOS.map((photo, i) => (
            <Reveal as="li" picture delay={i === 0 || i === 2 ? 0 : 70} key={photo.title}>
              <figure className={s.photo}>
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes={
                    i === 0 ? '(min-width: 900px) 66vw, 100vw' : '(min-width: 900px) 33vw, 50vw'
                  }
                  className={s.photoImg}
                  style={{ objectPosition: photo.focus }}
                />
                <figcaption className={s.caption}>
                  <span className={s.captionName}>{photo.title}</span>
                  <span className={s.captionDetail}>{photo.detail}</span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </ul>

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
