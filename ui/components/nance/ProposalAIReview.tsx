import { useEffect, useRef, useState } from 'react'
import type { ProposalAIReviewResult } from '@/lib/proposals/aiReview'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProposalForm.module.css'

type Props = {
  title: string
  body: string
  budgetHintUsd?: number
  onReview?: (review: ProposalAIReviewResult | undefined) => void
}

const dollars = (amount: number) => `$${Math.round(amount).toLocaleString('en-US')}`

const VERDICTS: Record<ProposalAIReviewResult['provisionalVote'], string> = {
  Approve: 'Looks ready',
  'Approve with conditions': 'Close, with a few changes',
  'Request rewrite': 'Needs a rewrite',
  Reject: 'Unlikely to pass as it is',
}

/** Scores a draft the way the Senate would, before it is sent. Advice only. */
export default function ProposalAIReview({ title, body, budgetHintUsd, onReview }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const [review, setReview] = useState<ProposalAIReviewResult>()
  const [quarterlyMaxUsd, setQuarterlyMaxUsd] = useState<number>()
  const requestId = useRef(0)

  // A result belongs to the draft it was made from, so any change clears it.
  useEffect(() => {
    requestId.current += 1
    setLoading(false)
    setError(undefined)
    setReview(undefined)
    onReview?.(undefined)
  }, [title, body, budgetHintUsd, onReview])

  async function runReview() {
    setError(undefined)
    if (!body.trim()) return setError('Import your document first.')
    if (!title.trim()) return setError('Add a title first.')

    const id = ++requestId.current
    setLoading(true)
    try {
      const res = await fetch('/api/proposals/ai-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          budgetHintUsd: budgetHintUsd || undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      if (id !== requestId.current) return
      if (!res.ok || !data?.review) throw new Error(data?.error)
      setReview(data.review)
      setQuarterlyMaxUsd(data.quarterlyMaxUsd)
      onReview?.(data.review)
    } catch (e: any) {
      if (id !== requestId.current) return
      console.error('AI check failed:', e)
      setError(e?.message || "The check didn't work. Try again, or send your proposal without it.")
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }

  const lists: [string, string[]][] = review
    ? [
        ['Serious problems', review.hardFlags],
        ['Fix these first', review.topIssues],
        ['It could pass if you', review.conditions],
      ]
    : []

  return (
    <section className={styles.check}>
      <h3>Check it with AI first (optional)</h3>
      <p>
        It scores your draft on what the Senate looks for and lists what to fix. It&apos;s advice
        only, and doesn&apos;t count as a vote.
      </p>
      <button type="button" className={home.ghost} onClick={runReview} disabled={loading}>
        {loading ? 'Checking…' : review ? 'Check again' : 'Check my proposal'}
      </button>
      <div role="status">
        {error && <p className={styles.error}>{error}</p>}
        {review && (
          <div className={styles.result}>
            <p className={styles.verdict}>
              {VERDICTS[review.provisionalVote] ?? review.provisionalVote}{' '}
              <span>{review.average} out of 10</span>
            </p>
            <p>{review.finding}</p>
            {review.askUsd != null && review.askWithinMax === false && quarterlyMaxUsd != null && (
              <p>
                You ask for {dollars(review.askUsd)}. The most one project can get this round is{' '}
                {dollars(quarterlyMaxUsd)}.
              </p>
            )}
            {lists.map(
              ([heading, items]) =>
                items.length > 0 && (
                  <div key={heading}>
                    <h4>{heading}</h4>
                    <ul className={styles.points}>
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )
            )}
            <h4>Scores</h4>
            <dl className={styles.scores}>
              {review.dimensions.map(({ key, label, score, note }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{score}/10</dd>
                  {note && <dd>{note}</dd>}
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </section>
  )
}
