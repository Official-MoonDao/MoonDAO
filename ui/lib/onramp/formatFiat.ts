/**
 * Every provider quotes a prefilled purchase in US dollars, so that is what the
 * buyer sees. Outside the US "$" can mean another currency, so it is spelled out.
 */
export function formatUsd(
  amount: number,
  { country, cents = false }: { country?: string | null; cents?: boolean } = {}
): string {
  const digits = cents ? 2 : 0
  const value = amount.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return `${country && country !== 'US' ? 'US$' : '$'}${value}`
}
