import { type ReactNode, useId, useState } from 'react'
import DirectoryImage from '../directory/DirectoryImage'
import styles from './Contributions.module.css'

type ExpandRowProps = {
  rank?: number
  title: string
  note: string
  /** The figure at the end of the row. */
  value?: string
  /** Whose work it is. Left out on rows about one submission. */
  person?: { name: string; image?: string | null }
  children: ReactNode
}

/** One line of a list that opens to more. */
export default function ExpandRow({ rank, title, note, value, person, children }: ExpandRowProps) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <li>
      <button
        type="button"
        className={styles.row}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {rank !== undefined && <span className={styles.rank}>{rank}</span>}
        {person && (
          <span className={styles.face}>
            <DirectoryImage
              key={person.image}
              src={person.image ?? undefined}
              name={person.name}
              sizes="3rem"
            />
          </span>
        )}
        <span className={styles.words}>
          <strong>{title}</strong>
          <small>{note}</small>
        </span>
        {value && <span className={styles.value}>{value}</span>}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      <div id={id} className={rank === undefined ? undefined : styles.inset}>
        {open && children}
      </div>
    </li>
  )
}
