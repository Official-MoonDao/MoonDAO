import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid'
import { arrivalLine, type RaceArrival } from '@/lib/lunar-atlas/raceCopy'
import b from '@/components/moonbase/BasePanel.module.css'

// One thing arriving at the Moon in a given year. `milestone` is its own dated landing; an
// entrant without one stands in the year its race expects, which is a softer claim.
export type YearArrival = RaceArrival

type TimelineScrubberProps = {
  minYear: number
  maxYear: number
  year: number
  onChange: (year: number) => void
  playing: boolean
  onTogglePlay: () => void
  /** What arrives in each year. A year with nothing in it says so. */
  arrivals: ReadonlyMap<number, YearArrival[]>
  nowYear: number
}

// The base, year by year. Drag, or press play, and the machines appear in the year they
// arrive; the line above the slider names them. It used to be a bar chart that named them on
// hover, which nobody on a phone could do.
//
// Years up to today are what really landed and the rest is what is planned, so the line
// always says which.
export default function TimelineScrubber({
  minYear,
  maxYear,
  year,
  onChange,
  playing,
  onTogglePlay,
  arrivals,
  nowYear,
}: TimelineScrubberProps) {
  const line =
    year >= maxYear && !playing
      ? 'Watch the base get built'
      : `${year <= nowYear ? 'Landed' : 'Planned'}: ${arrivalLine(arrivals.get(year) ?? [])}`
  const at = maxYear > minYear ? ((year - minYear) / (maxYear - minYear)) * 100 : 100

  return (
    <div className={b.years}>
      <button
        type="button"
        className={b.icon}
        onClick={onTogglePlay}
        aria-label={playing ? 'Pause' : 'Watch the base get built'}
      >
        {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
      </button>
      <div className={b.track}>
        <p className={b.caption}>{line}</p>
        <input
          type="range"
          min={minYear}
          max={maxYear}
          step={1}
          value={year}
          onChange={(event) => onChange(Number(event.target.value))}
          className={b.range}
          style={{ ['--at' as string]: `${at}%` }}
          aria-label="Year"
          aria-valuetext={`${year}. ${line}`}
        />
      </div>
      <output className={b.year}>{year}</output>
    </div>
  )
}
