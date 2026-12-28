// One person's contributions in a few numbers. Safe to import on the client.
import type { ContributionEntry } from './archive'
import type { ContributorStanding } from './matchups'

export type Earned = {
  eth: number
  /** Paid in USDC. Leaves out dollar values recorded beside an ETH payment. */
  usd: number
  /** MOONEY and vMOONEY together. */
  mooney: number
}

export type MyContributions = {
  /** All time. */
  total: number
  /** In the open quarter. */
  thisQuarter: number
  /** The open quarter, such as 20264; null if it can't be read. */
  cycleId: number | null
  /** Times peers chose this person's work in the last 90 days; null if it can't be read. */
  picks: number | null
  /** Share of the reward pool as things stand (0-1); null until something is ranked. */
  share: number | null
  earned: Earned
}

type Result = ContributionEntry['result']

/**
 * Adds up what someone was paid. A quarter's payout is per person and repeats
 * on each of their entries, so equal results within a quarter count once.
 */
export function totalEarned(entries: { cycleId: number; result?: Result }[]): Earned {
  const payments = new Map<string, Record<string, number>>()
  for (const { cycleId, result } of entries) {
    if (result?.reward) payments.set(`${cycleId}:${JSON.stringify(result)}`, result.reward)
  }
  const earned: Earned = { eth: 0, usd: 0, mooney: 0 }
  for (const reward of payments.values()) {
    const paid = (key: string) => Math.max(Number(reward[key]) || 0, 0)
    earned.eth += paid('reward_eth')
    if (!paid('reward_eth')) earned.usd += paid('reward_usd')
    earned.mooney += paid('reward_mooney') + paid('reward_vmooney')
  }
  return earned
}

export function summarizeMine(
  entries: { cycleId: number; result?: Result }[],
  cycleId: number | null,
  /** Null when standings could not be read. */
  standing: Pick<ContributorStanding, 'entries' | 'share'> | null
): MyContributions {
  return {
    total: entries.length,
    thisQuarter: cycleId == null ? 0 : entries.filter((e) => e.cycleId === cycleId).length,
    cycleId,
    picks: standing ? standing.entries.reduce((sum, e) => sum + e.wins, 0) : null,
    share: standing?.share ?? null,
    earned: totalEarned(entries),
  }
}

/** "$1,240", or "0.62 ETH" while the ETH price isn't known. Null when nothing was paid. */
export function earnedLabel(
  { eth, usd }: Pick<Earned, 'eth' | 'usd'>,
  ethPrice: number | undefined
): string | null {
  const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
  if (eth > 0 && !ethPrice) {
    const paidEth = `${eth.toLocaleString('en-US', { maximumFractionDigits: 3 })} ETH`
    return usd >= 1 ? `${paidEth} + ${dollars(usd)}` : paidEth
  }
  const total = usd + eth * (ethPrice ?? 0)
  return total >= 1 ? dollars(total) : null
}
