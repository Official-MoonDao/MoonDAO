import type { RankedChoiceTally } from '@/lib/elections/rankedChoice'
import { formatNumberUSStyle } from '@/lib/nance'
import home from '@/components/home/citizen/CitizenHome.module.css'
import ResultBars from '@/components/vote/ResultBars'
import vote from '@/components/vote/Vote.module.css'
import styles from './Elections.module.css'

export default function RankedChoiceResults({
  outcome,
  voterCount,
  isFinal = true,
  wonText = 'was elected',
  heading: Heading = 'h2',
}: {
  outcome: RankedChoiceTally
  voterCount: number
  /** False until the count has been checked and saved. */
  isFinal?: boolean
  /** Follows the winner's name. */
  wonText?: string
  heading?: 'h2' | 'h3'
}) {
  const { choices, rounds, winnerKey, winnerLabel, noneWon, tied } = outcome
  const labelFor = (key: number | string) =>
    choices.find((c) => c.key === Number(key))?.label ?? `Choice ${key}`
  const finalRound = rounds[rounds.length - 1]
  const finalEntries = finalRound
    ? Object.entries(finalRound.totals)
        .map(([key, vp]) => ({ key: Number(key), vp }))
        .sort((a, b) => b.vp - a.vp)
    : []

  const headline = tied
    ? 'The vote is tied'
    : winnerKey === null
    ? 'No winner'
    : noneWon
    ? isFinal
      ? 'The seat stays vacant'
      : '“None of the above” is ahead'
    : isFinal
    ? `${winnerLabel} ${wonText}`
    : `${winnerLabel} is ahead`

  return (
    <div>
      <Heading className={home.title}>{headline}</Heading>
      {tied && (
        <p className={vote.lead}>
          The count ended in an exact tie it cannot break, so the Senate will resolve it.
        </p>
      )}
      {noneWon && isFinal && (
        <p className={vote.lead}>“None of the above” won, so no one was elected.</p>
      )}
      {!tied && winnerKey !== null && rounds.length > 1 && (
        <p className={vote.lead}>
          It took {rounds.length} rounds. These are the shares in the last one.
        </p>
      )}
      {winnerKey === null && !tied && voterCount === 0 && (
        <p className={vote.lead}>No one voted.</p>
      )}

      {finalRound && finalRound.continuingVP > 0 && (
        <ResultBars
          bars={finalEntries.map(({ key, vp }) => ({
            key,
            name: labelFor(key),
            percent: (vp / finalRound.continuingVP) * 100,
            detail: `${formatNumberUSStyle(vp, true)} voting power`,
            tone: key === winnerKey && !noneWon ? 'for' : undefined,
          }))}
        />
      )}

      {rounds.length > 1 && (
        <>
          <h3 className={`${vote.sub} ${styles.roundsTitle}`}>Round by round</h3>
          <ol className={styles.rounds}>
            {rounds.map((round) => (
              <li key={round.round}>
                <h4>Round {round.round}</h4>
                <ul>
                  {Object.entries(round.totals)
                    .sort((a, b) => b[1] - a[1])
                    .map(([key, vp]) => (
                      <li key={key}>
                        <span>{labelFor(key)}</span>
                        <span>{formatNumberUSStyle(vp, true)}</span>
                      </li>
                    ))}
                </ul>
                {round.eliminated.length > 0 && (
                  <p>{round.eliminated.map(labelFor).join(' and ')} went out.</p>
                )}
                {round.exhaustedVP > 0 && (
                  <p>
                    {formatNumberUSStyle(round.exhaustedVP, true)} voting power had no ranked choice
                    left.
                  </p>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
