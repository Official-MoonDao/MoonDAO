import { isMoonDaoSafe, isProtocolPayer, normalizeProtocolAddress } from './payerClassification'

export type PayEventLike = {
  id?: string
  txHash?: string | null
  logIndex?: number | null
  from?: string | null
  caller?: string | null
  beneficiary?: string | null
  amount?: string | number | null
  timestamp?: number | null
}

export type PatronRow = {
  payer: string
  totalWei: bigint
  count: number
  firstTs: number
  lastTs: number
}

export type PatronExclusionReason = 'zeroAmount' | 'malformed'

function parseAmount(value: string | number | null | undefined): bigint | null {
  if (value == null || (typeof value === 'number' && !Number.isSafeInteger(value))) return null
  if (typeof value === 'string' && !/^\d+$/.test(value)) return null
  try {
    return BigInt(value)
  } catch {
    return null
  }
}

export function classifyPayEvent(
  ev: PayEventLike,
  chainSlug: string
):
  | { kind: 'patron'; amount: bigint; payer: string }
  | { kind: 'automatic' | 'safe' | 'other'; amount: bigint }
  | { kind: 'excluded'; reason: PatronExclusionReason } {
  const amount = parseAmount(ev.amount)
  if (amount == null) return { kind: 'excluded', reason: 'malformed' }
  if (amount <= 0n) return { kind: 'excluded', reason: 'zeroAmount' }

  // Bendystraw's `from` is the transaction sender: the bettor for a mint
  // slice, or the executor for a Safe payment. `caller` is from Juicebox Pay.
  const caller = normalizeProtocolAddress(ev.caller)
  if (!caller) return { kind: 'other', amount }
  if (isProtocolPayer(caller, chainSlug)) return { kind: 'automatic', amount }
  if (caller !== normalizeProtocolAddress(ev.beneficiary)) return { kind: 'other', amount }

  // A Safe can both seed a prize and forward trading fees. The Pay event
  // proves the route, not which of these it was.
  if (isMoonDaoSafe(caller, chainSlug)) return { kind: 'safe', amount }
  // Don't guess whether an unfamiliar intermediary is paying on its own behalf.
  if (caller !== normalizeProtocolAddress(ev.from)) return { kind: 'other', amount }
  return { kind: 'patron', amount, payer: caller }
}

export function isDirectPatronPay(ev: PayEventLike, chainSlug: string): boolean {
  return classifyPayEvent(ev, chainSlug).kind === 'patron'
}

export function aggregatePatrons(
  events: readonly PayEventLike[],
  chainSlug: string
): {
  patrons: PatronRow[]
  totalPaidWei: bigint
  totalDirectWei: bigint
  patronCount: number
  automatic: { count: number; totalWei: bigint }
  safePayments: { count: number; totalWei: bigint }
  otherRoutes: { count: number; totalWei: bigint }
  excluded: {
    zeroAmount: number
    malformed: number
  }
} {
  const byPayer = new Map<string, PatronRow>()
  let totalPaidWei = 0n
  let totalDirectWei = 0n
  const automatic = { count: 0, totalWei: 0n }
  const safePayments = { count: 0, totalWei: 0n }
  const otherRoutes = { count: 0, totalWei: 0n }
  const excluded = {
    zeroAmount: 0,
    malformed: 0,
  }

  for (const ev of events) {
    const classified = classifyPayEvent(ev, chainSlug)
    if (classified.kind === 'excluded') {
      excluded[classified.reason] += 1
      continue
    }
    const { amount } = classified
    totalPaidWei += amount
    if (classified.kind !== 'patron') {
      const route = { automatic, safe: safePayments, other: otherRoutes }[classified.kind]
      route.count += 1
      route.totalWei += amount
      continue
    }
    const { payer } = classified
    const ts = typeof ev.timestamp === 'number' && Number.isFinite(ev.timestamp) ? ev.timestamp : 0
    const existing = byPayer.get(payer)
    if (!existing) {
      byPayer.set(payer, {
        payer,
        totalWei: amount,
        count: 1,
        firstTs: ts,
        lastTs: ts,
      })
    } else {
      existing.totalWei += amount
      existing.count += 1
      existing.firstTs = Math.min(existing.firstTs, ts)
      existing.lastTs = Math.max(existing.lastTs, ts)
    }
    totalDirectWei += amount
  }

  const patrons = [...byPayer.values()].sort((a, b) => {
    if (a.totalWei === b.totalWei) return a.firstTs - b.firstTs
    return a.totalWei > b.totalWei ? -1 : 1
  })

  return {
    patrons,
    totalPaidWei,
    totalDirectWei,
    patronCount: patrons.length,
    automatic,
    safePayments,
    otherRoutes,
    excluded,
  }
}

export function applyPatronSuppression(
  result: ReturnType<typeof aggregatePatrons>,
  suppressed: ReadonlySet<string>
): ReturnType<typeof aggregatePatrons> {
  if (suppressed.size === 0) return result
  const kept: PatronRow[] = []
  let removedCount = 0
  let removedWei = 0n
  for (const row of result.patrons) {
    if (suppressed.has(row.payer)) {
      removedCount += row.count
      removedWei += row.totalWei
    } else {
      kept.push(row)
    }
  }
  return {
    ...result,
    patrons: kept,
    patronCount: kept.length,
    totalDirectWei: result.totalDirectWei - removedWei,
    otherRoutes: {
      count: result.otherRoutes.count + removedCount,
      totalWei: result.otherRoutes.totalWei + removedWei,
    },
  }
}
