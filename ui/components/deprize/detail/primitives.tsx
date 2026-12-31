import type { ReactNode } from 'react'
import { DePrizeState, DEPRIZE_STATE_META } from '@/lib/deprize/constants'
import { pickNotices, type NoticeItemBase } from '@/lib/deprize/noticeStack'
import p from '../Prize.module.css'

/** 44px is the platform floor for a finger, and an easy target for a cursor. */
export const TOUCH = 'min-h-[44px]'

/**
 * Lists that grow without bound (patrons, callers) get their own scroll so one
 * long prize cannot push the rest of the page — or the rest of the sidebar —
 * out of reach.
 */
export const SCROLL_LIST = 'max-h-[22rem] overflow-y-auto overscroll-contain'

export function StateBadge({
  state,
  labelOverride,
  title,
}: {
  state: DePrizeState
  labelOverride?: string
  title?: string
}) {
  const label = labelOverride ?? DEPRIZE_STATE_META[state]?.label ?? 'Unknown'
  return (
    <span
      className={state === DePrizeState.OPEN && !labelOverride ? p.live : p.badge}
      title={title}
    >
      {label}
    </span>
  )
}

export function Notice({ tone, children }: { tone: 'amber' | 'red'; children: ReactNode }) {
  return (
    <div className={`${p.notice} ${tone === 'red' ? p.alert : p.warn}`} role="status">
      {children}
    </div>
  )
}

export type NoticeItem = NoticeItemBase<ReactNode>

export { pickNotices } from '@/lib/deprize/noticeStack'

export function NoticeStack({ items }: { items: NoticeItem[] }) {
  const visible = pickNotices(items)
  if (visible.length === 0) return null
  return (
    <div className={p.stack}>
      {visible.map((item) => (
        <Notice key={item.id} tone={item.tone}>
          {item.body}
        </Notice>
      ))}
    </div>
  )
}
