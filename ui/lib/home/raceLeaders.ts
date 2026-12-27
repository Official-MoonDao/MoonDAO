export type RaceLeader = { name: string; percent: number }

/** Below this spread nobody has moved the market yet, so nobody is leading. */
const MIN_SPREAD = 1

/**
 * The front-runners of a race, highest chance first. Null when any price is
 * missing or the field is still level, so the page never invents a leader.
 */
export function raceLeaders(names: string[], percents: number[], count = 3): RaceLeader[] | null {
  if (names.length < 2 || names.length !== percents.length) return null
  if (!percents.every((percent) => Number.isFinite(percent) && percent >= 0)) return null
  if (Math.max(...percents) - Math.min(...percents) < MIN_SPREAD) return null
  return names
    .map((name, i) => ({ name, percent: Math.round(percents[i]) }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, count)
}
