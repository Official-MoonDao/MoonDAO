export interface InternalTx {
  blockNumber: string
  timeStamp: string
  hash: string
  traceId?: string
  from: string
  to: string
  value: string
  isError: string
}

export interface TreasuryReceipt {
  from: string
  timestamp: number
  valueETH: number
  hash: string
}

/**
 * An internal transfer is a trace, not a transaction. Multiple paid renewals
 * can have the same hash, sender and amount. Only a trace ID identifies a replay.
 */
function uniqueTreasuryTraces(rows: InternalTx[]): InternalTx[] {
  const seen = new Map<string, InternalTx>()
  const unique: InternalTx[] = []
  for (const row of rows) {
    if (
      !row ||
      typeof row.blockNumber !== 'string' ||
      !/^\d+$/.test(row.blockNumber) ||
      typeof row.timeStamp !== 'string' ||
      !/^\d+$/.test(row.timeStamp) ||
      !Number.isSafeInteger(Number(row.timeStamp) * 1000) ||
      !/^0x[\da-f]{64}$/i.test(row.hash) ||
      !['0', '1'].includes(row.isError) ||
      typeof row.value !== 'string' ||
      !/^\d+$/.test(row.value) ||
      BigInt(row.value) >= 2n ** 256n ||
      !/^0x[\da-f]{40}$/i.test(row.from) ||
      (row.to !== '' && !/^0x[\da-f]{40}$/i.test(row.to)) ||
      (row.traceId != null && typeof row.traceId !== 'string')
    ) {
      throw new Error('Invalid treasury trace')
    }
    if (row.traceId) {
      const key = `${row.hash.toLowerCase()}:${row.traceId}`
      const previous = seen.get(key)
      if (previous) {
        if (
          previous.from.toLowerCase() !== row.from.toLowerCase() ||
          previous.to.toLowerCase() !== row.to.toLowerCase() ||
          previous.value !== row.value ||
          previous.blockNumber !== row.blockNumber ||
          previous.timeStamp !== row.timeStamp ||
          previous.isError !== row.isError
        ) {
          throw new Error('Conflicting treasury traces')
        }
        continue
      }
      seen.set(key, row)
    }
    unique.push(row)
  }
  return unique
}

/**
 * Match successful transfers in both directions before selecting a date
 * window. A Safe paying a contract that sends the ETH back is not income.
 * Never spend an outbound leg twice or offset a different contract's payout.
 */
export function treasuryReceipts(traces: InternalTx[], treasury: string): TreasuryReceipt[] {
  const safe = treasury.toLowerCase()
  const outgoing = new Map<string, InternalTx[]>()
  const incoming = new Map<string, InternalTx[]>()
  for (const tx of uniqueTreasuryTraces(traces)) {
    if (tx.isError !== '0' || BigInt(tx.value) === 0n) continue
    const from = tx.from.toLowerCase()
    const to = tx.to.toLowerCase()
    if (from === to || (from !== safe && to !== safe)) continue
    const flows = from === safe ? outgoing : incoming
    const key = `${tx.hash.toLowerCase()}:${from === safe ? to : from}`
    const group = flows.get(key) ?? []
    group.push(tx)
    flows.set(key, group)
  }

  const receipts: TreasuryReceipt[] = []
  for (const [key, deposits] of incoming) {
    const remaining = deposits.map((tx) => BigInt(tx.value))
    const payments = outgoing.get(key) ?? []
    // In nested batches match the most specific call before its ancestors.
    payments.sort((a, b) => (b.traceId?.length ?? 0) - (a.traceId?.length ?? 0))
    for (const payment of payments) {
      // Etherscan encodes nested calls as e.g. 0_1 → 0_1_0. If a refund
      // returns less than was paid, don't debit the difference from a
      // separate renewal in a sibling call.
      const nested = (tx: InternalTx) =>
        payment.traceId && tx.traceId?.startsWith(`${payment.traceId}_`)
      const hasNestedReturn = deposits.some(nested)
      let paid = BigInt(payment.value)
      for (let i = 0; i < remaining.length && paid > 0n; i++) {
        // Fall back to hash + counterparty only for flat or missing paths.
        const tx = deposits[i]
        const unscoped = !payment.traceId || !tx.traceId?.includes('_')
        if (hasNestedReturn ? !nested(tx) : !unscoped) continue
        const offset = paid < remaining[i] ? paid : remaining[i]
        remaining[i] -= offset
        paid -= offset
      }
    }
    for (const [i, tx] of deposits.entries()) {
      const external = remaining[i]
      if (external > 0n) {
        receipts.push({
          from: tx.from,
          timestamp: Number(tx.timeStamp) * 1000,
          valueETH: Number(external) / 1e18,
          hash: tx.hash,
        })
      }
    }
  }
  return receipts.sort((a, b) => a.timestamp - b.timestamp)
}
