// One live prize at full width: its name and prize on top, the competitors on
// the left, the odds chart on the right.
import type { ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

export default function MarketHero({
  meta,
  title,
  subtitle,
  href,
  pool,
  action,
  rows,
  more,
  chart,
  links,
}: {
  meta: ReactNode
  title: string
  subtitle?: string
  href: string
  pool?: ReactNode
  /** The free prediction, ahead of the paid rows. */
  action?: ReactNode
  rows: ReactNode
  more?: ReactNode
  chart: ReactNode
  links?: ReactNode
}) {
  return (
    <article className={p.market}>
      <div className={p.marketHead}>
        <div>
          <p className={p.meta}>{meta}</p>
          <h2>
            <a href={href} className={`${home.heading} ${p.marketTitle}`}>
              {title}
            </a>
          </h2>
          {subtitle && <p className={p.marketText}>{subtitle}</p>}
        </div>
        <div className={p.marketSide}>
          {pool}
          {action}
        </div>
      </div>

      <div className={p.marketBody}>
        <div>
          <ul className={p.outcomes}>{rows}</ul>
          {more}
        </div>
        <div>{chart}</div>
      </div>
      {links && <div className={p.links}>{links}</div>}
    </article>
  )
}
