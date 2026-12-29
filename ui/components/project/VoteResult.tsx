import Link from 'next/link'
import type { ReactNode } from 'react'
import { projectTitle } from '@/lib/project/projectListing'
import styles from './ProjectVote.module.css'

type VoteResultProps = {
  rank: number
  name: string
  MDP: number | string | null
  percentage: number
  /** A short line under the name. */
  detail: ReactNode
  /** What the share means: a result, or what it is a share of. */
  outcome: ReactNode
  /** On the audit pages the row opens instead of linking to the project. */
  onToggle?: () => void
  isOpen?: boolean
  children?: ReactNode
}

/** One project in a list of results. */
export default function VoteResult({
  rank,
  name,
  MDP,
  percentage,
  detail,
  outcome,
  onToggle,
  isOpen = false,
  children,
}: VoteResultProps) {
  const hasMdp = MDP != null && MDP !== ''
  const title = projectTitle(name)
  const content = (
    <>
      <span className={styles.rank}>{rank}</span>
      <span className={styles.name}>
        {hasMdp && !onToggle ? <Link href={`/project/${MDP}`}>{title}</Link> : title}
      </span>
      <span className={styles.share}>{percentage.toFixed(2)}%</span>
      <span className={styles.detail}>
        {hasMdp && `MDP-${MDP}. `}
        {detail}
      </span>
      <span className={styles.outcome}>{outcome}</span>
      <span className={styles.bar} aria-hidden>
        <span style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }} />
      </span>
    </>
  )

  return (
    <li>
      {onToggle ? (
        <button
          type="button"
          className={`${styles.result} ${styles.toggle}`}
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          {content}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="2.2" />
          </svg>
        </button>
      ) : (
        <div className={styles.result}>{content}</div>
      )}
      {isOpen && children}
    </li>
  )
}

/** A result with a colored mark beside the word. */
export function Verdict({ passed }: { passed: boolean }) {
  return (
    <>
      <span className={`${styles.dot} ${passed ? styles.for : styles.against}`} aria-hidden />
      {passed ? 'Approved' : 'Not approved'}
    </>
  )
}
