import Link from 'next/link'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import s from '@/components/home/citizen/Sections.module.css'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import SwipeRow from './SwipeRow'
import c from './Campaign.module.css'

export type FeaturedCitizen = {
  id: string | number
  name: string
  image: string
  role: string
}

/** Citizens people may have heard of, in a row to swipe through. */
export default function FeaturedCitizensMarquee({
  citizens,
  cardHref,
  ctaLocation,
}: {
  citizens: FeaturedCitizen[]
  /** When set, every card links here instead of the member's profile. */
  cardHref?: string
  /** Marks those cards for join_cta_click. Profile links leave this unset. */
  ctaLocation?: string
}) {
  if (!citizens?.length) return null

  return (
    <section
      {...(ctaLocation ? { 'data-cta-location': ctaLocation } : {})}
      className={`${s.section} ${styles.print} ${c.night}`}
    >
      <SwipeRow title="Some of the Citizens you’ll meet" things="Citizens" className={c.people}>
        {citizens.map((citizen) => (
          <li key={citizen.id}>
            <Link
              href={cardHref || `/citizen/${generatePrettyLinkWithId(citizen.name, citizen.id)}`}
              className={c.person}
            >
              <span className={c.photo}>
                <IPFSRenderer
                  src={citizen.image}
                  fallback="/assets/citizen-default.webp"
                  alt=""
                  width={320}
                  height={320}
                />
              </span>
              <span className={c.personName}>{citizen.name}</span>
              <span className={c.personRole}>{citizen.role}</span>
            </Link>
          </li>
        ))}
      </SwipeRow>
    </section>
  )
}
