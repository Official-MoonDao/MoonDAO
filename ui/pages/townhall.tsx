import type { GetStaticProps } from 'next'
import { useEffect, useState } from 'react'
import { getSummaries, type TownHallSummary } from '@/lib/townhall/summaries'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import NextTownHall from '@/components/townhall/NextTownHall'
import styles from '@/components/townhall/TownHall.module.css'
import TownHallSummaryCard from '@/components/townhall/TownHallSummaryCard'

type Summaries = { summaries: TownHallSummary[]; total: number }

type TownHallProps = Summaries & { failed: boolean; builtAt: number }

const PAGE_SIZE = 5
const SEARCH_LIMIT = 100

async function fetchSummaries(query: string, signal?: AbortSignal): Promise<Summaries> {
  const response = await fetch(`/api/townhall/summaries?${query}`, { signal })
  if (!response.ok) throw new Error(`Town hall summaries returned ${response.status}`)
  return response.json()
}

export default function TownHall({ builtAt, ...initial }: TownHallProps) {
  const [past, setPast] = useState<Summaries & { failed: boolean }>(initial)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [found, setFound] = useState<(Summaries & { term: string; failed?: boolean }) | null>(null)
  const [attempt, setAttempt] = useState(0)
  const term = search.trim()

  useEffect(() => {
    if (!term) {
      setFound(null)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const results = await fetchSummaries(
          `limit=${SEARCH_LIMIT}&offset=0&search=${encodeURIComponent(term)}`,
          controller.signal
        )
        setFound({ ...results, term })
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('Town hall search failed:', error)
        setFound({ summaries: [], total: 0, term, failed: true })
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, attempt])

  const loadMore = async () => {
    setLoading(true)
    try {
      const { summaries, total } = await fetchSummaries(
        `limit=${PAGE_SIZE}&offset=${past.summaries.length}`
      )
      setPast((shown) => {
        const ids = new Set(shown.summaries.map(({ id }) => id))
        return {
          summaries: [...shown.summaries, ...summaries.filter(({ id }) => !ids.has(id))],
          // An empty page means there's nothing further, whatever the total says.
          total: summaries.length ? total : shown.summaries.length,
          failed: false,
        }
      })
    } catch (error) {
      console.error('Loading town halls failed:', error)
      setPast((shown) => ({ ...shown, failed: true }))
    } finally {
      setLoading(false)
    }
  }

  const { summaries, total, failed } = term && found ? found : past
  const searching = !!term && found?.term !== term
  const retry = () => {
    if (!term) return loadMore()
    setFound(null)
    setAttempt((n) => n + 1)
  }

  return (
    <>
      <WebsiteHead
        title="Town Hall"
        description="MoonDAO's weekly live call, every Thursday at 2 PM Central. See when the next one is, and read or watch past calls."
        image="/assets/townhall-metadata.png"
      />
      <DirectoryShell
        title="Town Hall"
        intro="Our weekly live call about proposals and projects. Anyone can join."
        artwork="/assets/home-print/rainbow-dusk.webp"
      >
        <NextTownHall builtAt={builtAt} />
        <section className={styles.past}>
          <h2 className={home.title}>Past calls</h2>
          <div className={styles.search}>
            <DirectorySearch value={search} onChange={setSearch} placeholder="Search past calls" />
          </div>
          <p className={styles.hint}>
            Use quotes for an exact phrase, OR for either word, or a minus sign to leave one out.
          </p>
          <div role="status">
            {searching ? (
              <p className={styles.count}>Searching…</p>
            ) : (
              !!term &&
              !failed &&
              total > 0 && (
                <p className={styles.count}>
                  {total > summaries.length
                    ? `Showing ${summaries.length} of ${total} calls`
                    : `${total} ${total === 1 ? 'call' : 'calls'}`}
                </p>
              )
            )}
          </div>
          {summaries.length > 0 && (
            <div className={styles.list} aria-busy={searching}>
              {summaries.map((summary, index) => (
                <TownHallSummaryCard
                  key={`${term && found ? 'found' : 'past'}-${summary.id}`}
                  summary={summary}
                  isFeatured={!term && index === 0}
                />
              ))}
            </div>
          )}
          {summaries.length === 0 && !searching && !loading && (
            <DirectoryEmpty
              message={
                failed
                  ? term
                    ? "The search didn't work."
                    : "Past calls didn't load."
                  : term
                  ? `No calls mention “${term}”.`
                  : 'No calls have been written up yet.'
              }
              action={
                failed
                  ? { label: 'Try again', onClick: retry }
                  : term
                  ? { label: 'Clear search', onClick: () => setSearch('') }
                  : undefined
              }
            />
          )}
          {!term && summaries.length > 0 && failed && (
            <p className={styles.error} role="alert">
              More calls didn’t load. Try again.
            </p>
          )}
          {!term && (loading || (summaries.length > 0 && summaries.length < total)) && (
            <button
              type="button"
              className={`${home.ghost} ${styles.more}`}
              onClick={loadMore}
              disabled={loading}
            >
              {loading ? 'Loading…' : 'Show more'}
            </button>
          )}
          <p className={styles.note}>
            AI writes these summaries, so check the recording before you quote one.
          </p>
        </section>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticProps: GetStaticProps<TownHallProps> = async () => {
  const builtAt = Date.now()
  try {
    const { summaries, total } = await getSummaries({ limit: PAGE_SIZE, offset: 0 })
    // Next can't send `undefined`.
    const props = JSON.parse(JSON.stringify({ summaries, total, failed: false, builtAt }))
    return { props, revalidate: 60 }
  } catch (error) {
    console.error('Loading town halls failed:', error)
    return { props: { summaries: [], total: 0, failed: true, builtAt }, revalidate: 10 }
  }
}
