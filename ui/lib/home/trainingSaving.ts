import { NON_CITIZEN_MARKUP } from '@/lib/marketplace/usdcListingPurchase'

export type TrainingListing = {
  title: string
  price: string
  currency: string
  /** Unix seconds; 0 when the listing never ends. */
  endTime: number
}

/** The Inspired 24, whose spaceflight classes are the Marketplace's clearest saving. */
export const TRAINING_TEAM_ID = 4

/** Read on 2026-12-27. Used when a live read fails, or off mainnet, until the class ends. */
export const VERIFIED_CLASS: TrainingListing = {
  title: 'I24 Spaceflight Training Class 6',
  price: '1000.00',
  currency: 'USDC',
  endTime: 1803016800,
}

/** Dollars a Citizen keeps on the next class, as others pay a markup. Null when none is on sale. */
export function trainingSaving(listings: TrainingListing[], now: Date = new Date()): number | null {
  const seconds = now.getTime() / 1000
  const prices = listings
    .filter(({ title, currency, endTime }) => {
      const ends = Number(endTime)
      return /\bclass\b/i.test(title) && currency === 'USDC' && (ends === 0 || ends > seconds)
    })
    .map(({ price }) => Number(price))
    .filter((price) => price > 0)
  if (!prices.length) return null
  return Math.floor(Math.min(...prices) * (NON_CITIZEN_MARKUP - 1) + 1e-6) || null
}
