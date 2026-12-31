import Link from 'next/link'
import { deprizePrefixedHref } from '@/lib/deprize/competitions'
import { DePrizeState } from '@/lib/deprize/constants'
import p from '../Prize.module.css'

export default function ProvenanceFooter(props: {
  hasLineage: boolean
  chainSlug: string
  state: DePrizeState
  supersededBy?: number
}) {
  if (!props.hasLineage || props.state !== DePrizeState.SUPERSEDED) return null
  return (
    <p className={`${p.notice} ${p.warn}`}>
      This prize was replaced
      {props.supersededBy ? (
        <>
          {' '}
          by{' '}
          <Link
            href={deprizePrefixedHref(props.chainSlug, props.supersededBy)}
            className={p.inline}
          >
            DePrize #{props.supersededBy}
          </Link>
        </>
      ) : null}
      . New bets go there. You can still cash out here.
    </p>
  )
}
