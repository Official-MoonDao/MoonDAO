import { useMemo, useRef, useState } from 'react'
import type { DocsSearchEntry } from '@/lib/docs/types'
import DirectorySearch from '@/components/directory/DirectorySearch'
import styles from './Docs.module.css'

function scoreEntry(query: string, entry: DocsSearchEntry): number {
  const q = query.toLowerCase()
  if (!q) return 0
  const title = entry.title.toLowerCase()
  if (title === q) return 1
  if (title.startsWith(q)) return 0.9
  if (title.includes(q)) return 0.75
  if (entry.headings.some((h) => h.toLowerCase().includes(q))) return 0.55
  if (entry.description.toLowerCase().includes(q)) return 0.4
  if (entry.body.toLowerCase().includes(q)) return 0.3
  return 0
}

/** Searches every page. The index is about 200 KB, so it waits until someone types. */
export default function DocsSearch() {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState<DocsSearchEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const loading = useRef(false)

  const load = () => {
    if (index || loading.current) return
    loading.current = true
    setFailed(false)
    fetch('/doc-search-index.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Docs search index failed: ${res.status}`)
        return res.json()
      })
      .then(setIndex)
      .catch((error) => {
        console.error(error)
        setFailed(true)
      })
      .finally(() => {
        loading.current = false
      })
  }

  const wanted = query.trim()
  const results = useMemo(() => {
    if (!index || !wanted) return []
    return index
      .map((entry) => ({ entry, score: scoreEntry(wanted, entry) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
  }, [index, wanted])

  const message = !wanted
    ? ''
    : failed
    ? 'Search isn’t working right now. Pick a page from the list below.'
    : !index
    ? 'Searching'
    : results.length === 0
    ? 'Nothing found. Try another word.'
    : ''

  return (
    <div className={styles.search} onKeyDown={(event) => event.key === 'Escape' && setQuery('')}>
      <DirectorySearch
        value={query}
        onChange={(value) => {
          setQuery(value)
          load()
        }}
        placeholder="Search the docs"
      />
      <p className={message ? styles.message : undefined} role="status">
        {message}
      </p>
      {results.length > 0 && (
        <ul className={styles.results} aria-label="Pages found">
          {results.map(({ entry }) => (
            <li key={entry.slug}>
              {/* A plain link: the client router has no route for /docs addresses. */}
              <a href={entry.href}>
                <strong>{entry.title}</strong>
                <span>{entry.slug.includes('/') ? entry.category : 'Docs'}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
