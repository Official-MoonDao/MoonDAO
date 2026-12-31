import { calculateTokensFromPayment } from '@/lib/juicebox/tokenCalculations'

const ONE_ETH = BigInt(10) ** BigInt(18)

/** Tokens a contributor gets for 1 ETH under the current rules, or null when those are unknown. */
export function tokensPerEth(ruleset: readonly any[] | null | undefined): number | null {
  if (!ruleset?.[0] || !ruleset?.[1]) return null
  const tokens = Number(calculateTokensFromPayment(ONE_ETH, ruleset))
  return Number.isFinite(tokens) && tokens > 0 ? tokens : null
}
