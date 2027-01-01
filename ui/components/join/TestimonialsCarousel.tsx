import type { TestimonialWithPhoto } from 'const/joinPageContent'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import s from '@/components/home/citizen/Sections.module.css'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import SwipeRow from './SwipeRow'
import c from './Campaign.module.css'

/** What members say about joining, in a row to swipe through. */
export default function TestimonialsCarousel({
  testimonials,
}: {
  testimonials: TestimonialWithPhoto[]
}) {
  if (!testimonials.length) return null

  return (
    <section className={`${s.section} ${s.voicesGround} ${styles.print}`}>
      <SwipeRow title="What members say" things="quotes" className={c.quotes}>
        {testimonials.map(({ name, affiliation, quote, image }) => (
          <li key={name}>
            <figure className={c.quote}>
              <blockquote>&ldquo;{quote}&rdquo;</blockquote>
              <figcaption className={c.quoteWho}>
                {image && (
                  <span className={c.quotePhoto}>
                    <IPFSRenderer
                      src={image}
                      fallback="/assets/citizen-default.webp"
                      alt=""
                      width={128}
                      height={128}
                    />
                  </span>
                )}
                <span className={c.quoteName}>
                  <b>{name}</b>
                  {affiliation}
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </SwipeRow>
    </section>
  )
}
