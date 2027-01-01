import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon } from '@heroicons/react/24/solid'
import { useEffect, useMemo, useState } from 'react'
import { computeRankedChoiceTally } from '@/lib/elections/rankedChoice'
import vote from '@/components/vote/Vote.module.css'
import styles from './Elections.module.css'

const CHOICES = [
  { key: 1, label: 'Alice' },
  { key: 2, label: 'Bob' },
  { key: 3, label: 'Carol' },
  { key: 0, label: 'None of the above' },
]

const VOTERS = [
  { name: 'Voter A', power: 40, ballot: [1] },
  { name: 'Voter B', power: 35, ballot: [2, 3] },
  { name: 'Voter C', power: 30, ballot: [3, 1] },
  { name: 'Voter D', power: 10, ballot: [0, 2] },
]

const STEPS = [
  {
    title: 'Round 1: count first choices',
    body: 'Each ballot counts fully for its 1st choice, weighted by voting power. To win, a choice needs more than half of the votes still in play. No one has that yet.',
  },
  {
    title: 'Round 2: last place is knocked out',
    body: '“None of the above” had the least, so it is out. Voter D’s ballot moves to their next choice, Bob. There is still no majority.',
  },
  {
    title: 'Round 3: repeat until someone has a majority',
    body: 'Carol is now last, so she is out. Voter C’s ballot moves to their next choice, Alice. Alice now has more than half and wins, thanks to Carol’s supporters.',
  },
]

const labelFor = (key: number) => CHOICES.find((c) => c.key === key)?.label ?? ''

export default function RankedChoiceExplainer() {
  const tally = useMemo(
    () =>
      computeRankedChoiceTally(
        VOTERS.map((v) => ({ address: v.name, vote: v.ballot })),
        Object.fromEntries(VOTERS.map((v) => [v.name, v.power])),
        CHOICES,
        0
      ),
    []
  )
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = tally.rounds.length - 1

  useEffect(() => {
    if (!playing) return
    if (step >= last) {
      setPlaying(false)
      return
    }
    const id = setTimeout(() => setStep((s) => s + 1), 3500)
    return () => clearTimeout(id)
  }, [playing, step, last])

  const round = tally.rounds[step]
  const out = new Set(tally.rounds.slice(0, step).flatMap((r) => r.eliminated))
  const previousOut = new Set(tally.rounds.slice(0, step - 1).flatMap((r) => r.eliminated))
  const activeChoice = (ballot: number[], eliminated: Set<number>) =>
    ballot.find((k) => !eliminated.has(k)) ?? null
  const isFinal = step === last
  const majority = round.continuingVP / 2

  return (
    <div className={styles.example}>
      <div className={styles.head}>
        <h3 className={vote.sub}>An example</h3>
        <div className={styles.controls}>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setStep((s) => Math.max(0, s - 1))
            }}
            disabled={step === 0}
            aria-label="Previous step"
            className={styles.tool}
          >
            <ChevronLeftIcon className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => {
              if (isFinal) setStep(0)
              setPlaying((p) => !p || isFinal)
            }}
            className={styles.play}
          >
            {playing ? (
              <PauseIcon className="h-5 w-5" aria-hidden />
            ) : (
              <PlayIcon className="h-5 w-5" aria-hidden />
            )}
            {playing ? 'Pause' : isFinal ? 'Replay' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setStep((s) => Math.min(last, s + 1))
            }}
            disabled={isFinal}
            aria-label="Next step"
            className={styles.tool}
          >
            <ChevronRightIcon className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      <div aria-live={playing ? 'off' : 'polite'}>
        <p className={styles.stepTitle}>{STEPS[step]?.title}</p>
        <p className={styles.stepText}>{STEPS[step]?.body}</p>
      </div>

      <div className={styles.halves}>
        <div>
          <h4>Ballots</h4>
          <ul>
            {VOTERS.map((voter) => {
              const active = activeChoice(voter.ballot, out)
              const moved = step > 0 && active !== activeChoice(voter.ballot, previousOut)
              return (
                <li key={voter.name} className={`${styles.voter} ${moved ? styles.moved : ''}`}>
                  <span>
                    {voter.name}, {voter.power} voting power
                  </span>
                  <span>
                    {voter.ballot.map((key, i) => {
                      const text = `${i + 1}. ${labelFor(key)}`
                      if (out.has(key)) return <s key={key}>{text}</s>
                      return key === active ? (
                        <b key={key}>{text}</b>
                      ) : (
                        <span key={key}>{text}</span>
                      )
                    })}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <h4>Count</h4>
          <ul>
            {CHOICES.map((choice) => {
              const vp = round.totals[choice.key] ?? 0
              const isOut = out.has(choice.key)
              const pct = round.continuingVP > 0 ? (vp / round.continuingVP) * 100 : 0
              const won = isFinal && choice.key === tally.winnerKey
              return (
                <li key={choice.key} className={styles.count}>
                  <div>
                    {isOut ? (
                      <s>{choice.label}</s>
                    ) : (
                      <span>
                        {choice.label}
                        {won && ' wins'}
                      </span>
                    )}
                    <span>{isOut ? 'Out' : vp}</span>
                  </div>
                  <span className={styles.track} aria-hidden>
                    <span className={won ? styles.won : undefined} style={{ width: `${pct}%` }} />
                  </span>
                </li>
              )
            })}
          </ul>
          <p>
            The line marks half the votes still in play. A choice needs more than{' '}
            {majority.toFixed(1)} to win.
          </p>
        </div>
      </div>
    </div>
  )
}
