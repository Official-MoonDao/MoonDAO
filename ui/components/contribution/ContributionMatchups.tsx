import { usePrivy } from '@privy-io/react-auth'
import Link from 'next/link'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import { authFetch } from '@/lib/contributions/authFetch'
import { cardTitle } from '@/lib/contributions/cardTitle'
import type { MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import { matchupKey } from '@/lib/contributions/matchupKeys'
import {
  FLAG_REASONS,
  MATCHUP_WINDOW_DAYS,
  MAX_AREAS_SHOWN,
  MIN_MATCHUPS_FOR_PAYOUT,
  MIN_VOTERS_FOR_PAYOUT,
  type FlagReason,
  type MatchupCard,
} from '@/lib/contributions/matchups'
import type { MatchupResponse, PickResponse } from '@/pages/api/contributions/matchup'
import WorkLinks from './WorkLinks'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Contributions.module.css'

type Choice = string | 'neither'
type LastPick = {
  /** The matchup this pick answered; null in preview mode. */
  id: string | null
  cards: [MatchupCard, MatchupCard]
  choice: Choice
  authors: PickResponse['authors']
}

type Gate = 'sign-in' | 'not-citizen'

class GateError extends Error {
  constructor(message: string, readonly gate: Gate) {
    super(message)
  }
}

const RULES = [
  {
    title: 'Pick one, or neither',
    body: 'Choose the one you think had more impact, then see who did the work. If neither is something the community should reward, such as simply attending a meeting, pick “Neither”. It counts against both.',
  },
  {
    title: 'What you are shown',
    body: 'Submissions with the fewest comparisons come up first, so every one gets enough votes. You never see your own work, two by the same person, or the same pair twice. You see any one submission at most 3 times a day.',
  },
  {
    title: 'One strong submission beats many weak ones',
    body: 'A submission is worth its win rate squared. A person’s best counts in full, and each extra one counts for less.',
  },
  {
    title: 'What gets ranked',
    body: `A submission needs ${MIN_MATCHUPS_FOR_PAYOUT} comparisons by at least ${MIN_VOTERS_FOR_PAYOUT} different people to be ranked. The bottom 25% earn nothing. Flags go to the Senate and don’t change scores.`,
  },
]

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function FlagControl({
  flagged,
  onFlag,
}: {
  flagged: boolean
  onFlag: (reason: FlagReason) => void
}) {
  const [open, setOpen] = useState(false)

  if (flagged) return <p className={styles.flagged}>Flagged for the Senate to review.</p>
  if (!open) {
    return (
      <button type="button" className={styles.quiet} onClick={() => setOpen(true)}>
        Flag a problem
      </button>
    )
  }
  return (
    <div className={styles.reasons} role="group" aria-label="What is the problem?">
      {(Object.keys(FLAG_REASONS) as FlagReason[]).map((reason) => (
        <button
          key={reason}
          type="button"
          className={styles.quiet}
          onClick={() => {
            setOpen(false)
            onFlag(reason)
          }}
        >
          {FLAG_REASONS[reason]}
        </button>
      ))}
      <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>
        Cancel
      </button>
    </div>
  )
}

function CardText({ card }: { card: MatchupCard }) {
  const [open, setOpen] = useState(false)
  const long = card.description.length > 420
  const facts = [
    card.areas.slice(0, MAX_AREAS_SHOWN).join(' · '),
    card.submittedAt && formatDate(card.submittedAt),
  ].filter(Boolean)

  return (
    <div className={styles.cardText}>
      {facts.length > 0 && <p className={styles.cardFacts}>{facts.join(' · ')}</p>}
      {card.title && <h3>{card.title}</h3>}
      <p className={long && !open ? styles.clamped : undefined}>{card.description}</p>
      {long && (
        <button type="button" className={styles.quiet} onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Read all'}
        </button>
      )}
      <WorkLinks links={card.links} />
    </div>
  )
}

function ContributionCard({
  card,
  busy,
  flagged,
  canFlag,
  onPick,
  onFlag,
}: {
  card: MatchupCard
  busy: boolean
  flagged: boolean
  canFlag: boolean
  onPick: () => void
  onFlag: (reason: FlagReason) => void
}) {
  return (
    <article className={styles.card} aria-label={cardTitle(card)}>
      <CardText key={card.id} card={card} />
      {/* Stays in place from pair to pair, so it keeps the focus of someone using a keyboard. */}
      <button
        type="button"
        className={`${home.button} ${styles.pick}`}
        aria-disabled={busy}
        aria-label={`This one: ${cardTitle(card)}`}
        onClick={onPick}
      >
        This one
      </button>
      {canFlag && <FlagControl key={`flag-${card.id}`} flagged={flagged} onFlag={onFlag} />}
    </article>
  )
}

function By({ author }: { author?: MatchupAuthor }) {
  if (!author) return null
  return (
    <>
      {' by '}
      {author.profileUrl ? (
        <Link href={author.profileUrl} target="_blank">
          {author.name}
        </Link>
      ) : (
        author.name
      )}
    </>
  )
}

/** The pair just judged, and who did the work once the pick is saved. */
function LastPickRecap({ pick }: { pick: LastPick }) {
  const [first, second] =
    pick.choice === pick.cards[1].id ? [pick.cards[1], pick.cards[0]] : pick.cards
  const neither = pick.choice === 'neither'
  const named = (card: MatchupCard) => (
    <>
      “{cardTitle(card)}”
      <By author={pick.authors?.[card.id]} />
    </>
  )
  return (
    <p>
      {neither ? 'You picked neither: ' : 'You picked '}
      {named(first)}
      {neither ? ' and ' : ', over '}
      {named(second)}.
    </p>
  )
}

/** Stands in for the pair when there is nothing to compare. */
function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.notice}>
      <h2 className={home.title}>{title}</h2>
      {children}
    </div>
  )
}

export type MatchupProgress = {
  /** Picks since this voter's latest submission; null until known. */
  sinceSubmission: number | null
}

// The evaluation half of contributions: head-to-head matchups, on
// /contributions/evaluate. `onProgress` reports the voter's count so the page
// can show how far they are from their own submission.
export default function ContributionMatchups({
  onProgress,
}: {
  onProgress?: (progress: MatchupProgress) => void
}) {
  const { ready, authenticated, login } = usePrivy()
  const account = useActiveAccount()
  // Voting is for signed-in Citizens; the server checks both.
  const voter = authenticated && account?.address ? account.address.toLowerCase() : null
  const [gate, setGate] = useState<Gate | null>(null)
  const [matchup, setMatchup] = useState<MatchupResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastPick, setLastPick] = useState<LastPick | null>(null)
  const [flagged, setFlagged] = useState<Record<string, boolean>>({})
  // Local-testing escape hatch for the daily limit; ignored by a deployed build.
  const [ignoreLimit, setIgnoreLimit] = useState(false)
  // The pair after the one on screen, fetched while the voter reads, so a
  // pick can move on without waiting for the network.
  const upcoming = useRef<{ after: string; promise: Promise<MatchupResponse> } | null>(null)

  const fetchMatchup = useCallback(
    async (exclude: string[] = []): Promise<MatchupResponse> => {
      const params = new URLSearchParams({ voter: voter || '' })
      if (exclude.length > 0) params.set('exclude', exclude.join(','))
      const res = await authFetch(`/api/contributions/matchup?${params}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        const message = body?.message || 'Could not load a matchup'
        if (body?.reason === 'sign-in' || body?.reason === 'not-citizen') {
          throw new GateError(message, body.reason)
        }
        throw new Error(message)
      }
      return body
    },
    [voter]
  )

  // `ahead` is a pair fetched earlier; `exclude` keeps the cards just judged
  // out of a fresh fetch, whose pick may not be saved yet; `minVotes` covers
  // a count read before that pick was saved.
  const loadMatchup = useCallback(
    async (
      options: {
        ahead?: Promise<MatchupResponse>
        exclude?: string[]
        minVotes?: number
        minPicks?: number
        minSkips?: number
      } = {}
    ) => {
      if (!voter) return
      setLoading(true)
      setError(null)
      setGate(null)
      try {
        let body: MatchupResponse
        try {
          body = await (options.ahead ?? fetchMatchup(options.exclude))
        } catch (err) {
          if (!options.ahead) throw err
          body = await fetchMatchup(options.exclude)
        }
        const next = {
          ...body,
          votesToday: Math.max(body.votesToday, options.minVotes ?? 0),
          picksTotal: Math.max(body.picksTotal, options.minPicks ?? 0),
          // A pick still being saved counts here as it does in the total.
          gateEvaluations:
            body.gateEvaluations + Math.max(0, (options.minPicks ?? 0) - body.picksTotal),
          sinceSubmission:
            body.sinceSubmission + Math.max(0, (options.minPicks ?? 0) - body.picksTotal),
          skipsToday: Math.max(body.skipsToday, options.minSkips ?? 0),
        }
        setMatchup(next)
        upcoming.current = null
        if (next.cards && next.matchupId) {
          const promise = fetchMatchup(next.cards.map((c) => c.id))
          promise.catch(() => {}) // surfaced when it's used
          upcoming.current = { after: next.matchupId, promise }
        }
      } catch (err) {
        if (err instanceof GateError) {
          setGate(err.gate)
          setMatchup(null)
        } else setError(err instanceof Error ? err.message : 'Could not load a matchup')
      } finally {
        setLoading(false)
      }
    },
    [voter, fetchMatchup]
  )

  useEffect(() => {
    if (voter) loadMatchup()
    else if (ready) {
      // Signed out: nothing to load, and no pair left over from another account.
      setMatchup(null)
      setLastPick(null)
      setLoading(false)
    }
  }, [voter, ready, loadMatchup])

  // Tell the server once per visit who showed up (signed out, a Citizen, or
  // not), so we can tell "nobody came" from "people were turned away".
  const visitSent = useRef<string | null>(null)
  useEffect(() => {
    // Signed in but the wallet hasn't loaded yet: wait, or it counts as signed out.
    if (!ready || (authenticated && !voter)) return
    const who = voter || 'signed-out'
    if (visitSent.current === who) return
    visitSent.current = who
    authFetch('/api/contributions/matchup-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voter: voter || '' }),
    }).catch(() => {})
  }, [ready, authenticated, voter])

  const atLimit =
    !!matchup && matchup.storage && !ignoreLimit && matchup.votesToday >= matchup.maxVotesPerDay

  const skipsLeft = matchup ? Math.max(0, matchup.maxSkipsPerDay - matchup.skipsToday) : 0

  // Saves a pick in the background; the page has already moved on.
  const savePick = useCallback(
    async (matchupId: string, next: Choice | null) => {
      const dropRecap = () => setLastPick((p) => (p?.id === matchupId ? null : p))
      try {
        const res = await authFetch('/api/contributions/matchup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voter,
            matchupId,
            winnerId: next,
            ignoreDailyLimit: ignoreLimit,
          }),
        })
        const body = await res.json()
        if (!res.ok) {
          if (next) dropRecap()
          if (res.status === 429 && next) {
            setMatchup((m) => (m ? { ...m, votesToday: m.maxVotesPerDay } : m))
            return
          }
          if (res.status === 429) {
            setMatchup((m) => (m ? { ...m, skipsToday: m.maxSkipsPerDay } : m))
          }
          throw new Error(body?.message || 'Could not save your pick')
        }
        const pick = body as PickResponse
        if (!next) {
          setMatchup((m) => (m ? { ...m, skipsToday: Math.max(m.skipsToday, pick.skipsToday) } : m))
          return
        }
        setMatchup((m) => (m ? { ...m, votesToday: Math.max(m.votesToday, pick.votesToday) } : m))
        setLastPick((p) => (p?.id === matchupId ? { ...p, authors: pick.authors } : p))
      } catch (err) {
        if (next) dropRecap()
        setError(err instanceof Error ? err.message : 'Could not save your pick')
      }
    },
    [voter, ignoreLimit]
  )

  // `next` is a contribution id, 'neither', or null to skip. The next pair
  // shows at once; the pick saves in the background and the recap fills in
  // who did the work when it lands.
  const submit = useCallback(
    (next: Choice | null) => {
      if (!matchup?.cards || loading || !voter) return
      const { matchupId, cards, votesToday } = matchup
      if (!next && skipsLeft <= 0) return
      if (next) setLastPick({ id: matchupId, cards, choice: next, authors: null })
      if (matchupId) savePick(matchupId, next)
      loadMatchup({
        ahead:
          matchupId && upcoming.current?.after === matchupId ? upcoming.current.promise : undefined,
        exclude: cards.map((c) => c.id),
        minVotes: votesToday + (next && matchupId ? 1 : 0),
        minPicks: matchup.picksTotal + (next && matchupId ? 1 : 0),
        minSkips: matchup.skipsToday + (!next && matchupId ? 1 : 0),
      })
    },
    [matchup, loading, voter, skipsLeft, savePick, loadMatchup]
  )

  const flag = useCallback(
    async (contributionId: string, reason: FlagReason) => {
      if (!voter) return
      setFlagged((f) => ({ ...f, [contributionId]: true }))
      try {
        const res = await authFetch('/api/contributions/matchup-flag', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ voter, contributionId, reason }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          throw new Error(body?.message || 'Could not save your flag')
        }
      } catch (err) {
        setFlagged((f) => ({ ...f, [contributionId]: false }))
        setError(err instanceof Error ? err.message : 'Could not save your flag')
      }
    },
    [voter]
  )

  // ← / → to pick, N for neither, S to skip.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (!matchup?.cards || loading || atLimit) return
      const key = matchupKey(e)
      if (key === 'left') submit(matchup.cards[0].id)
      else if (key === 'right') submit(matchup.cards[1].id)
      else if (key === 'neither') submit('neither')
      else if (key === 'skip') submit(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [matchup, loading, atLimit, submit])

  // Preview mode saves nothing, so there is no count to report.
  const sinceSubmission = matchup?.storage && voter ? matchup.sinceSubmission : null
  useEffect(() => {
    onProgress?.({ sinceSubmission })
  }, [onProgress, sinceSubmission])

  const cards = matchup?.cards
  const canFlag = matchup?.storage ?? false

  // Someone who read down to the buttons starts the next pair from its top.
  const pair = useRef<HTMLDivElement>(null)
  const pairId = cards?.map((card) => card.id).join()
  const lastPair = useRef<string>()
  useEffect(() => {
    if (!pairId) return
    if (lastPair.current && pair.current && pair.current.getBoundingClientRect().top < 0) {
      pair.current.scrollIntoView()
    }
    lastPair.current = pairId
  }, [pairId])

  return (
    <section id="evaluate">
      {matchup && !matchup.storage && (
        <p className={styles.preview}>
          This is a preview. Picks aren&apos;t saved, because vote storage isn&apos;t set up here.
        </p>
      )}

      <div role="status" className={styles.recap}>
        {lastPick && <LastPickRecap pick={lastPick} />}
      </div>

      {error && (
        <p role="alert" className={styles.error}>
          {error}{' '}
          <button type="button" className={styles.quiet} onClick={() => loadMatchup()}>
            Try again
          </button>
        </p>
      )}

      {ready && !voter ? (
        <Notice title="Sign in to compare">
          <p>
            Only MoonDAO Citizens can vote. Anyone can see the{' '}
            <Link href="/contributions#standings">standings</Link>.
          </p>
          <button type="button" onClick={() => login()} className={home.button}>
            Sign in
          </button>
        </Notice>
      ) : gate === 'sign-in' ? (
        // Signed in here, but the server could not confirm the session.
        <Notice title="We couldn’t confirm your sign-in">
          <p>Your session may have expired. Try again, or sign out and back in.</p>
          <button type="button" onClick={() => loadMatchup()} className={home.button}>
            Try again
          </button>
        </Notice>
      ) : gate === 'not-citizen' ? (
        <Notice title="Only Citizens can vote">
          <p>
            This wallet doesn’t hold an active MoonDAO Citizen. Anyone can see the{' '}
            <Link href="/contributions#standings">standings</Link>.
          </p>
          <Link href="/join" className={home.button} data-cta-location="evaluate">
            Become a Citizen
          </Link>
        </Notice>
      ) : atLimit ? (
        <Notice title="That’s all for today. Thank you">
          <p>
            You made {matchup?.votesToday} picks, and {matchup?.maxVotesPerDay} is the most for one
            day. Come back tomorrow for more.
          </p>
          <Link href="/contributions#standings" className={home.ghost}>
            See the standings
          </Link>
          {process.env.NODE_ENV === 'development' && (
            <button
              type="button"
              className={styles.quiet}
              onClick={() => {
                setIgnoreLimit(true)
                loadMatchup()
              }}
            >
              Continue anyway (local testing only)
            </button>
          )}
        </Notice>
      ) : cards ? (
        <div ref={pair} className={styles.compare} aria-busy={loading}>
          <div className={styles.compareHead}>
            <h2 className={home.title}>Which had more impact?</h2>
            {matchup?.storage && (
              <p>
                {matchup.votesToday} of {matchup.maxVotesPerDay} picks today
              </p>
            )}
          </div>
          <div className={styles.pair}>
            {cards.map((card, i) => (
              <ContributionCard
                key={i}
                card={card}
                busy={loading}
                flagged={!!flagged[card.id]}
                canFlag={canFlag}
                onPick={() => submit(card.id)}
                onFlag={(reason) => flag(card.id, reason)}
              />
            ))}
          </div>
          <div className={styles.passes}>
            <button
              type="button"
              onClick={() => submit('neither')}
              aria-disabled={loading}
              className={home.ghost}
            >
              Neither deserves a reward
            </button>
            <button
              type="button"
              onClick={() => submit(null)}
              aria-disabled={loading || skipsLeft <= 0}
              className={home.ghost}
            >
              Skip ({skipsLeft} left)
            </button>
          </div>
          <p className={styles.passNote}>
            {skipsLeft > 0
              ? '“Neither” counts against both. Skipping counts for nothing.'
              : 'No skips left today. Pick one, or neither.'}
            <span className={styles.keys}>
              {' '}
              Keyboard: ← or → to pick, N for neither, S to skip.
            </span>
          </p>
        </div>
      ) : loading ? (
        <p role="status">Loading…</p>
      ) : !error ? (
        <Notice title="There’s nothing to compare yet">
          <p>
            It takes at least two submissions from the last {MATCHUP_WINDOW_DAYS} days
            {matchup
              ? `, and there ${matchup.poolSize === 1 ? 'is' : 'are'} ${matchup.poolSize}.`
              : '.'}
          </p>
          <Link href="/contributions" className={home.ghost}>
            Submit your work
          </Link>
        </Notice>
      ) : null}

      <details className={styles.rules}>
        <summary>
          How comparing and scoring work
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </summary>
        <div>
          {RULES.map(({ title, body }) => (
            <div key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </details>
    </section>
  )
}
