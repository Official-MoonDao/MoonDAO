import type { Standing } from './matchups'

type Minimums = { minMatchups: number; minVoters: number }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** How often people picked a submission, once enough of them have compared it. */
export function pickRate({ status, winRate }: Standing): string | undefined {
  return status === 'needs-votes' ? undefined : `${Math.round((winRate ?? 0) * 100)}%`
}

/** How far along a submission is: its comparisons, or what it needs before it is ranked. */
export function standingText(standing: Standing, { minMatchups, minVoters }: Minimums): string {
  const { status, matchups, voters, flags } = standing
  const parts = []
  if (status !== 'needs-votes') {
    parts.push(count(matchups, 'comparison', 'comparisons'))
    if (status === 'cut') parts.push('Below the cutoff')
  } else if (matchups < minMatchups) {
    parts.push(`Needs ${count(minMatchups - matchups, 'more comparison', 'more comparisons')}`)
  } else {
    parts.push(
      `Needs ${count(Math.max(1, minVoters - voters), 'more person', 'more people')} to compare it`
    )
  }
  if (flags) parts.push(`Flagged ${flags === 1 ? 'once' : `${flags} times`}`)
  return parts.join('. ')
}
