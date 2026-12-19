import {
  deprizeForecastHref,
  getDePrizeCompetition,
  isKnownDePrizeCompetition,
} from '@/lib/deprize/competitions'
import { deprizeForecastVoteId } from '@/lib/deprize/forecastVote'

export type ForecastPrizeRow = {
  title: string
  href: string
  voteId?: number
  deprizeId: number
}

export function shouldShowForecastPrizeBox({
  forecasts,
  openPrizes,
}: {
  forecasts: unknown[]
  openPrizes: unknown[]
}): boolean {
  return forecasts.length > 0 || openPrizes.length > 0
}

/** Listed competition ids on this chain. Unlisted historical entries stay out. */
export function listedOpenPrizeIds(chainSlug: string): number[] {
  const ids: number[] = []
  for (let id = 1; id <= 32; id++) {
    if (!isKnownDePrizeCompetition(chainSlug, id)) continue
    if (getDePrizeCompetition(chainSlug, id).unlisted) continue
    ids.push(id)
  }
  return ids
}

export function forecastVoteIdForPrize(chainSlug: string, deprizeId: number): number {
  return deprizeForecastVoteId(deprizeId, chainSlug)
}

/**
 * Map a Forecasts vote id back to a listed prize. First Tracks and Water Ice
 * keep their atlas vote ids, so prize ids 2 and 3 are not treated as those races.
 */
export function prizeIdForForecastVoteId(chainSlug: string, voteId: number): number | undefined {
  if (!Number.isInteger(voteId) || voteId <= 0) return undefined
  for (const deprizeId of listedOpenPrizeIds(chainSlug)) {
    if (forecastVoteIdForPrize(chainSlug, deprizeId) === voteId) return deprizeId
  }
  return undefined
}

export function forecastPrizeHref(chainSlug: string, deprizeId: number): string {
  return deprizeForecastHref(deprizeId, chainSlug)
}

export function shapeForecastRows(
  rows: Array<{ voteId?: unknown }>,
  chainSlug: string
): ForecastPrizeRow[] {
  const seen = new Set<number>()
  const shaped: ForecastPrizeRow[] = []
  for (const row of rows) {
    const voteId = Number(row?.voteId)
    const deprizeId = prizeIdForForecastVoteId(chainSlug, voteId)
    if (deprizeId === undefined || seen.has(deprizeId)) continue
    seen.add(deprizeId)
    shaped.push({
      title: getDePrizeCompetition(chainSlug, deprizeId).title,
      href: forecastPrizeHref(chainSlug, deprizeId),
      voteId,
      deprizeId,
    })
  }
  return shaped
}

export function shapeOpenPrizeRows(
  prizes: Array<{ deprizeId?: unknown }>,
  chainSlug: string
): ForecastPrizeRow[] {
  const listed = new Set(listedOpenPrizeIds(chainSlug))
  const seen = new Set<number>()
  const shaped: ForecastPrizeRow[] = []
  for (const prize of prizes) {
    const deprizeId = Number(prize?.deprizeId)
    if (!listed.has(deprizeId) || seen.has(deprizeId)) continue
    seen.add(deprizeId)
    shaped.push({
      title: getDePrizeCompetition(chainSlug, deprizeId).title,
      href: forecastPrizeHref(chainSlug, deprizeId),
      deprizeId,
    })
  }
  return shaped
}
