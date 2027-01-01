import { ReactNode, useState } from 'react'
import { classNames } from '@/lib/utils/tailwind'
import styles from './Votes.module.css'

export interface VotesProps {
  summarySection?: ReactNode
  voteItems: ReactNode[]
  footerSection?: ReactNode
  emptyStateMessage?: string
  isLoading?: boolean
  title?: string
  subtitle?: ReactNode
  onTitleClick?: () => void
  containerClassName?: string
  showContainer?: boolean
}

// A long list opens on request, so what comes after it stays close on phones.
const SHORT = 8

/** A list of who voted. */
export default function Votes({
  summarySection,
  voteItems,
  footerSection,
  emptyStateMessage = 'No one has voted.',
  isLoading = false,
  title,
  subtitle,
  onTitleClick,
  containerClassName = '',
}: VotesProps) {
  const [showAll, setShowAll] = useState(false)
  const isShort = !showAll && voteItems.length > SHORT + 2
  const shown = isShort ? voteItems.slice(0, SHORT) : voteItems

  return (
    <div className={containerClassName}>
      {title && (
        <h3>{onTitleClick ? <button onClick={onTitleClick}>{title}</button> : <>{title}</>}</h3>
      )}
      {subtitle}
      {summarySection}
      {isLoading ? (
        <p className={styles.empty} role="status">
          Loading votes
        </p>
      ) : shown.length > 0 ? (
        <ul className={styles.list}>
          {shown.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>{emptyStateMessage}</p>
      )}
      {isShort && (
        <button type="button" className={styles.more} onClick={() => setShowAll(true)}>
          Show all {voteItems.length}
        </button>
      )}
      {footerSection}
    </div>
  )
}

export function VoteItem({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={className}>{children}</div>
}

export function VoteItemHeader({
  leftContent,
  rightContent,
}: {
  leftContent: ReactNode
  rightContent?: ReactNode
}) {
  return (
    <div className={styles.row}>
      <div className={styles.left}>{leftContent}</div>
      {rightContent != null && <div className={styles.right}>{rightContent}</div>}
    </div>
  )
}

export function VoteItemDetails({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={classNames(styles.detail, className)}>{children}</div>
}
