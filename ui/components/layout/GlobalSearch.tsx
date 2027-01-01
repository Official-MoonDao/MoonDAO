import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DocsSearchEntry } from '@/lib/docs/types'
import { searchSite, START_PAGES, type SearchHit } from '@/lib/search/siteSearch'
import { NavLink } from './NavLink'
import styles from './SiteNav.module.css'

type Docs = { state: 'loading' | 'ready' | 'failed'; entries: DocsSearchEntry[] }

const LIST_ID = 'site-search-results'
const optionId = (index: number) => `${LIST_ID}-${index}`

export default function GlobalSearch({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const [docs, setDocs] = useState<Docs>({ state: 'loading', entries: [] })
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typed = query.trim()
  const hits: Omit<SearchHit, 'isDoc'>[] = useMemo(
    () => (typed ? searchSite(typed, docs.entries) : START_PAGES),
    [typed, docs.entries]
  )
  // The docs can arrive after the arrow keys were used, and change the order.
  const at = hits.findIndex((hit) => hit.href === chosen)

  const loadDocs = useCallback(async (signal?: AbortSignal) => {
    setDocs({ state: 'loading', entries: [] })
    try {
      const res = await fetch('/doc-search-index.json', { signal })
      if (!res.ok) throw new Error(`Docs index answered ${res.status}`)
      const entries = await res.json()
      if (!Array.isArray(entries)) throw new Error('Docs index is not a list')
      setDocs({ state: 'ready', entries })
    } catch (error) {
      if (signal?.aborted) return
      console.error('Loading the docs index failed:', error)
      setDocs({ state: 'failed', entries: [] })
    }
  }, [])

  useEffect(() => {
    input.current?.focus()
    const controller = new AbortController()
    void loadDocs(controller.signal)
    return () => controller.abort()
  }, [loadDocs])

  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Enter also confirms a word in Japanese or Chinese keyboards.
    if (event.nativeEvent.isComposing || !hits.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setChosen(hits[Math.min(at + 1, hits.length - 1)].href)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setChosen(at > 0 ? hits[at - 1].href : null)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      // Before anything is typed or chosen there is nothing to open. And never open the
      // first result in place of a chosen one that is no longer in the list.
      const target = chosen === null ? (typed ? 0 : -1) : at
      const link = list.current?.children[target]
      if (link instanceof HTMLElement) link.click()
    }
  }

  return (
    <div className={styles.search} data-cta-location="search" role="search">
      <div className={styles.searchField}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M20.5 20.5l-5-5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Search pages and docs"
          aria-autocomplete="list"
          aria-expanded={hits.length > 0}
          aria-controls={LIST_ID}
          aria-activedescendant={at >= 0 ? optionId(at) : undefined}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Search pages and docs"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setChosen(null)
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className={styles.icon} aria-label="Close search" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        </button>
      </div>

      {!typed && <p className={styles.searchTitle}>Try one of these</p>}
      {hits.length > 0 && (
        <div
          ref={list}
          id={LIST_ID}
          role="listbox"
          aria-label={typed ? 'Results' : 'Pages to start with'}
          className={styles.results}
        >
          {hits.map((hit, index) => (
            <ResultLink
              key={hit.href}
              hit={hit}
              id={optionId(index)}
              selected={index === at}
              onClick={onClose}
            />
          ))}
        </div>
      )}

      <div role="status">
        {typed && !hits.length && (
          <div className={styles.searchNote}>
            {docs.state === 'loading' ? (
              <p>Searching the docs…</p>
            ) : (
              <>
                <p>
                  Nothing found for <strong>{typed}</strong>.
                </p>
                <p>
                  Looking for a person, team or project? Search the{' '}
                  <NavLink href="/network" className={styles.retry} onClick={onClose}>
                    network
                  </NavLink>{' '}
                  or the{' '}
                  <NavLink href="/projects" className={styles.retry} onClick={onClose}>
                    projects
                  </NavLink>
                  .
                </p>
              </>
            )}
          </div>
        )}
        {typed && docs.state === 'failed' && (
          <div className={styles.searchNote}>
            The docs didn&apos;t load, so they aren&apos;t searched.{' '}
            <button
              type="button"
              className={styles.retry}
              onClick={() => {
                // This button goes away while it loads, so the field takes the focus back.
                input.current?.focus()
                void loadDocs()
              }}
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

type ResultLinkProps = {
  hit: Omit<SearchHit, 'isDoc'>
  id: string
  selected: boolean
  onClick: () => void
}

function ResultLink({ hit, id, selected, onClick }: ResultLinkProps) {
  const props = {
    id,
    role: 'option',
    'aria-selected': selected,
    // The arrow keys choose a result while the focus stays in the field.
    tabIndex: -1,
    className: styles.result,
    onClick,
  }
  const words = (
    <>
      <b>{hit.title}</b>
      <span>{hit.description}</span>
    </>
  )
  // The client router has no route for /docs. See components/docs/DocsLink.tsx.
  if (hit.href.startsWith('/docs'))
    return (
      <a href={hit.href} {...props}>
        {words}
      </a>
    )
  return (
    <NavLink href={hit.href} {...props}>
      {words}
    </NavLink>
  )
}
