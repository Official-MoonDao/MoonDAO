/** What someone voted for on a governance proposal, in the words the page uses. */
export type VoteChoice = 'For' | 'Against' | 'Abstained'

const CHOICES: Record<string, VoteChoice> = { '1': 'For', '2': 'Against', '3': 'Abstained' }

/**
 * The side that got most of a vote. New votes put everything on one side; some old ones
 * are split. Tableland returns the vote as an object or as JSON text.
 */
export function voteChoice(raw: unknown): VoteChoice | null {
  let shares = raw
  if (typeof raw === 'string') {
    try {
      shares = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!shares || typeof shares !== 'object') return null
  let best: VoteChoice | null = null
  let most = 0
  for (const [key, value] of Object.entries(shares)) {
    const share = Number(value)
    if (CHOICES[key] && share > most) {
      best = CHOICES[key]
      most = share
    }
  }
  return best
}
