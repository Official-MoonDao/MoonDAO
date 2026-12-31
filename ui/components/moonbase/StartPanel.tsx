import { ChevronRightIcon, PlayIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { raceCopy } from '@/lib/lunar-atlas/raceCopy'
import StepIcon from '@/components/home/citizen/StepIcon'
import b from './BasePanel.module.css'

export type RaceEntry = {
  raceId: string
  /** One of the four races with a prize. */
  onLadder: boolean
  /** Its prize market is open. */
  open: boolean
  teams: number
  /** Who the market favors, when anyone is ahead. */
  leader?: { name: string; percent: number }
  /** For a race with no words of its own. */
  title: string
}

/** The one line under a race's question. */
export function raceLine({ onLadder, open, teams, leader }: RaceEntry): string {
  if (leader) return `${leader.name} leads with ${leader.percent}%`
  const field = `${teams} teams`
  return onLadder && !open ? `${field}, prize still planned` : field
}

export function RaceButton({
  race,
  onSelect,
  onHover,
}: {
  race: RaceEntry
  onSelect: (raceId: string) => void
  onHover?: (raceId: string | null) => void
}) {
  const copy = raceCopy(race.raceId)
  return (
    <button
      type="button"
      className={`${b.race} ${copy?.tab ? '' : b.plain}`}
      onClick={() => onSelect(race.raceId)}
      onMouseEnter={() => onHover?.(race.raceId)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(race.raceId)}
      onBlur={() => onHover?.(null)}
    >
      {copy?.tab && <StepIcon name={copy.tab} />}
      <span className={b.raceWords}>
        <b>{copy?.question ?? race.title}</b>
        <span>{raceLine(race)}</span>
      </span>
      <ChevronRightIcon className={b.go} aria-hidden strokeWidth={2} />
    </button>
  )
}

/** What a visitor meets first: what this is, and four questions to pick from. */
export default function StartPanel({
  races,
  onSelect,
  onHover,
  onMore,
}: {
  races: RaceEntry[]
  onSelect: (raceId: string) => void
  onHover: (raceId: string | null) => void
  onMore: () => void
}) {
  return (
    <>
      <div className={b.intro}>
        <h1 className={b.name}>Moon Base Zero</h1>
        <p>Real teams are racing to build this. Pick a race and predict who wins, for free.</p>
      </div>
      <ul className={b.races}>
        {races
          .filter((race) => race.onLadder)
          .map((race) => (
            <li key={race.raceId}>
              <RaceButton race={race} onSelect={onSelect} onHover={onHover} />
            </li>
          ))}
      </ul>
      <div className={b.foot}>
        <Link href="/moonbase/tour#power" className={b.text}>
          <PlayIcon aria-hidden strokeWidth={2} />
          Take the tour
        </Link>
        <button type="button" className={b.text} onClick={onMore}>
          More to explore
        </button>
      </div>
    </>
  )
}
