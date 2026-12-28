import Link from 'next/link'
import type { ReactNode } from 'react'
import { deprizeIndexHref } from '@/lib/deprize/competitions'
import { DePrizeState } from '@/lib/deprize/constants'
import { goalIndexCategory, PROJECT_TYPE_LABEL } from '@/lib/lunar-atlas/display'
import type { SharedGoal } from '@/lib/lunar-atlas/types'
import CategoryIcon from '@/components/deprize/CategoryIcon'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { StateBadge, TOUCH } from './primitives'
import p from '../Prize.module.css'

/** Why a finished prize has no winner. */
const NO_WINNER_COPY: Partial<Record<DePrizeState, string>> = {
  [DePrizeState.NO_WINNER]: 'No winner. Every share pays out the same, whichever team it backs.',
  [DePrizeState.CANCELLED]: 'Cancelled. Every share pays out the same, whichever team it backs.',
  [DePrizeState.M2_FAILED]: 'The winner did not deliver. Refunds are available.',
}

export default function PrizeHeader({
  title,
  question,
  showBadge,
  state,
  statusLabelOverride,
  badgeTitle,
  abnormalStatus,
  raceGoal,
  years,
  winner,
  showResolved,
  chainSlug,
  articleHref,
  children,
}: {
  title: string
  question?: string
  showBadge?: boolean
  /** Not known until the prize has loaded. */
  state?: DePrizeState
  statusLabelOverride?: string
  badgeTitle?: string
  abnormalStatus?: boolean
  raceGoal: SharedGoal | undefined
  /** When it should happen, for a race with no market yet. */
  years?: string
  /** Named the way the rest of the page names it. No link for "any other team". */
  winner?: { name: string; href?: string }
  showResolved?: boolean
  chainSlug: string
  articleHref?: string
  /** The prize money and the main action. */
  children?: ReactNode
}) {
  const category = raceGoal ? goalIndexCategory(raceGoal) : undefined
  const live = state === DePrizeState.OPEN && !abnormalStatus
  const noWinner =
    showResolved && !winner && state !== undefined ? NO_WINNER_COPY[state] : undefined

  return (
    <>
      <div className={p.crumbs}>
        <Link
          href={deprizeIndexHref(chainSlug)}
          className={`${p.link} inline-flex items-center ${TOUCH}`}
        >
          All prizes
        </Link>
        {(articleHref || raceGoal) && (
          <div>
            {articleHref && (
              <Link href={articleHref} className={`${p.link} inline-flex items-center ${TOUCH}`}>
                Read the guide
              </Link>
            )}
            {raceGoal && (
              <Link
                href={`/moonbase?race=${raceGoal.id}`}
                className={`${p.link} inline-flex items-center ${TOUCH}`}
              >
                See it in Moonbase
              </Link>
            )}
          </div>
        )}
      </div>
      <h1 className={`${home.display} ${p.name}`}>{title}</h1>
      {question && <p className={p.question}>{question}</p>}
      <p className={p.meta}>
        {showBadge && state !== undefined ? (
          <StateBadge
            state={state}
            labelOverride={abnormalStatus ? statusLabelOverride : undefined}
            title={badgeTitle}
          />
        ) : (
          live && <span className={p.live}>Live</span>
        )}
        {category && (
          <span>
            <CategoryIcon category={category} />
            {PROJECT_TYPE_LABEL[category]}
          </span>
        )}
        {years && <span>Expected {years}</span>}
      </p>
      {winner && (
        <p className={p.winner}>
          <span>Winner</span>{' '}
          {winner.href ? <Link href={winner.href}>{winner.name}</Link> : winner.name}
        </p>
      )}
      {noWinner && <p className={p.question}>{noWinner}</p>}
      {children && <div className={p.headActions}>{children}</div>}
    </>
  )
}
