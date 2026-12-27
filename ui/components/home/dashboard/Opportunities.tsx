import Image from 'next/image'
import type { Opportunity } from '@/lib/dashboard/opportunities'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import SmartLink from './SmartLink'
import d from './Dashboard.module.css'

function Art({ card }: { card: Opportunity }) {
  if (card.date) {
    const date = new Date(card.date)
    return (
      <span className={`${d.art} ${d.date}`} aria-hidden>
        <span>{date.toLocaleDateString(undefined, { month: 'short' })}</span>
        <span className={d.day}>{date.getDate()}</span>
      </span>
    )
  }
  return (
    <span className={d.art} aria-hidden>
      {card.image ? (
        <Image
          src={getIPFSGateway(card.image)}
          alt=""
          fill
          sizes="240px"
          className={card.logo ? d.logo : undefined}
        />
      ) : (
        <span className={d.artFigure}>{card.figure ?? card.label}</span>
      )}
    </span>
  )
}

/** Small previews of what a citizen could take up now. Swipes on a phone, stacks beside the feed. */
export default function Opportunities({ cards }: { cards: Opportunity[] }) {
  if (cards.length === 0) return null
  return (
    <section className={d.opps} data-cta-location="dashboard-opportunities">
      <h2 className={d.sectionTitle}>For you</h2>
      <ul className={d.oppList}>
        {cards.map((card) => (
          <li key={card.key} className={d.oppItem}>
            <SmartLink href={card.href} className={d.opp} data-testid={`opportunity-${card.key}`}>
              <Art card={card} />
              <span className={d.oppText}>
                <span className={d.oppLabel}>{card.label}</span>
                <span className={d.oppTitle}>{card.title}</span>
                <span className={d.oppDetail}>{card.detail}</span>
              </span>
            </SmartLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
