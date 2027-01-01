import { ChevronDownIcon, ChevronUpIcon, XMarkIcon } from '@heroicons/react/24/solid'
import { useEffect, useRef } from 'react'
import type { RankedChoice } from '@/lib/elections/rankedChoice'
import vote from '@/components/vote/Vote.module.css'
import styles from './Elections.module.css'

export type BallotChoice = RankedChoice & {
  handle?: string
  bio?: string
  platformUrl?: string
}

const ORDINALS = ['1st', '2nd', '3rd']
export function ordinal(n: number) {
  return ORDINALS[n - 1] ?? `${n}th`
}

function ChoiceDetails({ choice }: { choice: BallotChoice }) {
  return (
    <div className={styles.details}>
      <p className={styles.choiceName}>
        {choice.label}
        {choice.handle && <span>{choice.handle}</span>}
      </p>
      {choice.bio && <p>{choice.bio}</p>}
      {choice.platformUrl && (
        <a
          href={choice.platformUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.about}
        >
          More about {choice.label}
        </a>
      )}
    </div>
  )
}

export default function RankedBallot({
  choices,
  value,
  onChange,
  disabled = false,
}: {
  choices: BallotChoice[]
  value: number[]
  onChange: (value: number[]) => void
  disabled?: boolean
}) {
  const labelFor = (key: number) => choices.find((c) => c.key === key)?.label ?? `Choice ${key}`
  const unranked = choices.filter((c) => !value.includes(c.key))

  // The button that was pressed often goes away, so the focus moves to the next useful one.
  const root = useRef<HTMLDivElement>(null)
  const focusNext = useRef<string[] | null>(null)
  useEffect(() => {
    const names = focusNext.current
    focusNext.current = null
    for (const name of names ?? []) {
      const button = root.current?.querySelector<HTMLButtonElement>(`[data-button="${name}"]`)
      if (button && !button.disabled) return button.focus()
    }
  }, [value])

  const change = (next: number[], focus: string[]) => {
    focusNext.current = focus
    onChange(next)
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length) return
    const next = [...value]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    change(next, to < from ? [`up-${item}`, `down-${item}`] : [`down-${item}`, `up-${item}`])
  }

  if (disabled) {
    return (
      <ul className={`${styles.choices} ${styles.ballot}`} style={{ gap: 0 }}>
        {choices.map((choice) => (
          <li key={choice.key} className={styles.choice}>
            <ChoiceDetails choice={choice} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div ref={root} className={styles.ballot}>
      <section>
        <div className={styles.head}>
          <h3 className={vote.sub}>Your ranking</h3>
          {value.length > 0 && (
            <button
              type="button"
              onClick={() =>
                change(
                  [],
                  choices.map((c) => `add-${c.key}`)
                )
              }
              className={styles.clear}
            >
              Clear
            </button>
          )}
        </div>
        {value.length > 0 ? (
          <ol className={styles.ranking} aria-label="Your ranking">
            {value.map((key, rank) => (
              <li key={key} className={styles.ranked}>
                <span className={styles.place}>{ordinal(rank + 1)}</span>
                <p className={styles.name}>{labelFor(key)}</p>
                <div className={styles.tools}>
                  <button
                    type="button"
                    className={styles.tool}
                    data-button={`up-${key}`}
                    onClick={() => move(rank, rank - 1)}
                    disabled={rank === 0}
                    aria-label={`Move ${labelFor(key)} up`}
                  >
                    <ChevronUpIcon className="h-5 w-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={styles.tool}
                    data-button={`down-${key}`}
                    onClick={() => move(rank, rank + 1)}
                    disabled={rank === value.length - 1}
                    aria-label={`Move ${labelFor(key)} down`}
                  >
                    <ChevronDownIcon className="h-5 w-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={styles.tool}
                    onClick={() =>
                      change(
                        value.filter((k) => k !== key),
                        [`add-${key}`]
                      )
                    }
                    aria-label={`Remove ${labelFor(key)} from your ranking`}
                  >
                    <XMarkIcon className="h-5 w-5" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.none}>Choose someone below to make them your 1st choice.</p>
        )}
      </section>

      {unranked.length > 0 && (
        <section>
          <div className={styles.head}>
            <h3 className={vote.sub}>{value.length === 0 ? 'Choices' : 'Add more if you like'}</h3>
          </div>
          <ul className={styles.choices}>
            {unranked.map((choice, index) => (
              <li key={choice.key} className={styles.choice}>
                <ChoiceDetails choice={choice} />
                <button
                  type="button"
                  className={styles.add}
                  data-button={`add-${choice.key}`}
                  aria-label={`Rank ${choice.label} ${ordinal(value.length + 1)}`}
                  onClick={() => {
                    const next = unranked[index + 1] ?? unranked[index - 1]
                    change([...value, choice.key], [next ? `add-${next.key}` : `up-${choice.key}`])
                  }}
                >
                  Rank {ordinal(value.length + 1)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
