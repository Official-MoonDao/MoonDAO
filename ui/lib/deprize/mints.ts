import { DEPRIZE_MINT_ADDRESSES, DEPRIZE_PAST_MINT_ADDRESSES } from 'const/config'

/** Every DePrizeMint that has taken bets on `chainSlug`: the current one first, then past ones. */
export function deprizeMintAddresses(
  chainSlug: string,
  current: Record<string, string> = DEPRIZE_MINT_ADDRESSES,
  past: Record<string, string[]> = DEPRIZE_PAST_MINT_ADDRESSES
): string[] {
  return [current[chainSlug], ...(past[chainSlug] ?? [])].filter(Boolean)
}
