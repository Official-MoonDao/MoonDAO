import Link from 'next/link'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import s from '@/components/home/citizen/Sections.module.css'
import AdaptiveImage from '@/components/layout/AdaptiveImage'
import SwipeRow from './SwipeRow'
import c from './Campaign.module.css'

export type FeaturedTeam = {
  id: string | number
  name: string
  image: string
}

/** Teams in the network, in a row to swipe through. */
export default function FeaturedTeamsMarquee({
  teams,
  cardHref,
  ctaLocation,
}: {
  teams: FeaturedTeam[]
  /** When set, every card links here instead of the member's profile. */
  cardHref?: string
  /** Marks those cards for join_cta_click. Profile links leave this unset. */
  ctaLocation?: string
}) {
  if (!teams?.length) return null

  return (
    <section
      {...(ctaLocation ? { 'data-cta-location': ctaLocation } : {})}
      className={`${s.section} ${styles.print} ${c.night} ${c.joined}`}
    >
      <SwipeRow title="Teams in the network" things="Teams" className={c.people}>
        {teams.map((team) => (
          <li key={team.id}>
            <Link href={cardHref || `/team/${generatePrettyLink(team.name)}`} className={c.person}>
              <span className={c.photo}>
                {team.image ? (
                  <AdaptiveImage src={team.image} alt="" width={320} height={320} />
                ) : (
                  <span className={c.letter} aria-hidden="true">
                    {Array.from(team.name.trim())[0]?.toUpperCase()}
                  </span>
                )}
              </span>
              <span className={c.personName}>{team.name}</span>
            </Link>
          </li>
        ))}
      </SwipeRow>
    </section>
  )
}
