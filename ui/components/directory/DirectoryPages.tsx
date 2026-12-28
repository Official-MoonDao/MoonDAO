import home from '../home/citizen/CitizenHome.module.css'
import styles from './Directory.module.css'

type DirectoryPagesProps = {
  page: number
  maxPage: number
  onChange: (page: number) => void
}

export default function DirectoryPages({ page, maxPage, onChange }: DirectoryPagesProps) {
  if (maxPage <= 1) return null

  return (
    <nav className={styles.pages} aria-label="Directory pages">
      <button
        type="button"
        className={home.ghost}
        disabled={page <= 1}
        aria-label="Previous page"
        onClick={() => onChange(page - 1)}
      >
        Previous
      </button>
      <p className={styles.pageNumber} aria-live="polite">
        {page} of {maxPage}
      </p>
      <button
        type="button"
        className={home.ghost}
        disabled={page >= maxPage}
        aria-label="Next page"
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </nav>
  )
}
