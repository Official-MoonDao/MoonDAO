import Link from 'next/link'
import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/contributions/authFetch'
import { EVALUATE_PATH } from '@/lib/contributions/evaluateFirst'
import type { MatchupCard } from '@/lib/contributions/matchups'
import type { FeedPost } from '@/lib/dashboard/types'
import type { MatchupResponse, PickResponse } from '@/pages/api/contributions/matchup'
import d from './Dashboard.module.css'

const TRIES = 3

/**
 * A pair this citizen can judge fairly: the feed around it names authors, so a
 * pair with a contribution that's in the feed is passed over.
 */
async function loadPair(
  voter: string,
  named: Set<string>,
  request: typeof authFetch
): Promise<MatchupResponse | null> {
  for (let i = 0; i < TRIES; i++) {
    const res = await request(`/api/contributions/matchup?${new URLSearchParams({ voter })}`)
    if (!res.ok) return null
    const matchup: MatchupResponse = await res.json()
    if (!matchup.cards || !matchup.matchupId || matchup.votesToday >= matchup.maxVotesPerDay) {
      return null
    }
    if (!matchup.cards.some((card) => named.has(card.id))) return matchup
  }
  return null
}

function Choice({ card, busy, onPick }: { card: MatchupCard; busy: boolean; onPick: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={d.choice}>
      {card.title && <h4 className={d.oppTitle}>{card.title}</h4>}
      <p className={`${d.choiceText} ${open ? d.choiceOpen : d.clamp}`}>{card.description}</p>
      {open &&
        card.links.map((link) => (
          <a key={link} href={link} target="_blank" rel="noreferrer" className={d.choiceLink}>
            {link.replace(/^https?:\/\/(www\.)?/, '')}
          </a>
        ))}
      <button type="button" onClick={() => setOpen(!open)} className={d.quiet}>
        {open ? 'Show less' : 'Read all'}
      </button>
      <button type="button" onClick={onPick} disabled={busy} className={d.pick}>
        This one
      </button>
    </div>
  )
}

/** One pair of contributions to compare. Nothing at all when there isn't a fair one. */
export default function PeerPick({
  address,
  posts,
  request = authFetch,
}: {
  address?: string
  posts: FeedPost[]
  request?: typeof authFetch
}) {
  const voter = address?.toLowerCase()
  const [matchup, setMatchup] = useState<MatchupResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [thanks, setThanks] = useState('')

  useEffect(() => {
    setMatchup(null)
    setThanks('')
    setError('')
    if (!voter) return
    let cancelled = false
    loadPair(voter, new Set(posts.map((post) => post.key)), request)
      .then((next) => {
        if (!cancelled) setMatchup(next)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [voter, posts, request])

  if (!voter || !matchup?.cards) return null

  const pick = async (winnerId: string) => {
    setBusy(true)
    setError('')
    try {
      const res = await request('/api/contributions/matchup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voter, matchupId: matchup.matchupId, winnerId }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message)
      const author = (body as PickResponse).authors?.[winnerId]?.name
      setThanks(author ? `Thank you. That was ${author}'s work.` : 'Thank you.')
    } catch (err) {
      setError((err instanceof Error && err.message) || 'Your pick was not saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={d.panel} data-testid="peer-pick">
      {thanks ? (
        <div role="status">
          <h3 className={d.postTitle}>{thanks}</h3>
          <Link href={EVALUATE_PATH} className={d.seeWork}>
            Compare more
          </Link>
        </div>
      ) : (
        <>
          <h3 className={d.postTitle}>Which had more impact?</h3>
          <p className={d.postBody}>Your pick helps share out this quarter&apos;s rewards.</p>
          <div className={d.choices}>
            {matchup.cards.map((card) => (
              <Choice key={card.id} card={card} busy={busy} onPick={() => pick(card.id)} />
            ))}
          </div>
          <button type="button" onClick={() => pick('neither')} disabled={busy} className={d.quiet}>
            Neither
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </article>
  )
}
