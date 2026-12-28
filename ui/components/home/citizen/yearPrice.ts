import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'

/** Today's price of a year, never a made-up one: dollars, then ETH, then the terms alone. */
export function yearPrice({
  quotedUsd,
  yearEthLabel,
}: Pick<CitizenOffer, 'quotedUsd' | 'yearEthLabel'>): string {
  if (quotedUsd) return `About $${quotedUsd} for 12 months`
  if (yearEthLabel) return `${yearEthLabel} for 12 months`
  return 'One payment, 12 months'
}
