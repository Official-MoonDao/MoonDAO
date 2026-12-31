import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline'
import { LADDER_GOAL_IDS } from '@/lib/deprize/capabilityLadder'
import { raceCopy } from '@/lib/lunar-atlas/raceCopy'
import StepIcon from '@/components/home/citizen/StepIcon'
import b from './BasePanel.module.css'

/** The four races with a prize, and the way to everything else. Same drawings as the homepage. */
export default function RaceTabs({
  raceId,
  onSelect,
  onMore,
}: {
  /** The open race. Null while the list of the others is open. */
  raceId: string | null
  onSelect: (raceId: string) => void
  onMore: () => void
}) {
  return (
    <div className={b.tabs} role="group" aria-label="Races">
      {LADDER_GOAL_IDS.map((id) => {
        const copy = raceCopy(id)
        if (!copy?.tab) return null
        return (
          <button
            key={id}
            type="button"
            className={b.tab}
            aria-pressed={raceId === id}
            onClick={() => onSelect(id)}
          >
            <StepIcon name={copy.tab} />
            {copy.tab}
          </button>
        )
      })}
      <button
        type="button"
        className={b.tab}
        aria-pressed={!raceId || !LADDER_GOAL_IDS.includes(raceId)}
        onClick={onMore}
      >
        <EllipsisHorizontalIcon aria-hidden strokeWidth={1.5} />
        More
      </button>
    </div>
  )
}
