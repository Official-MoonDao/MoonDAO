/**
 * Canonical, on-chain subscription revenue.
 *
 * Share one complete Arbitrum trace snapshot across subscription windows,
 * historical charts and program revenue. Only cache successful reads.
 */
import { CITIZEN_ADDRESSES, TEAM_ADDRESSES, MOONDAO_ARBITRUM_TREASURY } from 'const/config'
import { InternalTx, TreasuryReceipt, treasuryReceipts } from './treasuryReceipts'

const CITIZEN_ADDRESS = CITIZEN_ADDRESSES['arbitrum']
const TEAM_ADDRESS = TEAM_ADDRESSES['arbitrum']

export type { InternalTx } from './treasuryReceipts'
export const TREASURY_SOURCE =
  'https://api.etherscan.io/v2/api?chainid=42161&module=account&action=txlistinternal&address=' +
  MOONDAO_ARBITRUM_TREASURY

interface TxRecord {
  timestamp: number // ms
  valueETH: number
  hash: string
}

let memo: { fetchedAt: number; receipts: TreasuryReceipt[] } | null = null
let pending: Promise<TreasuryReceipt[]> | null = null
const TTL_MS = 10 * 60 * 1000 // 10 min
const PAGE_SIZE = 1000

export class TreasuryReceiptsUnavailable extends Error {}

async function fetchPage(startBlock: number, apiKey: string): Promise<InternalTx[]> {
  const url =
    `${TREASURY_SOURCE}&startblock=${startBlock}&endblock=9999999999` +
    `&page=1&offset=${PAGE_SIZE}&sort=asc&apikey=${encodeURIComponent(apiKey)}`
  for (let attempt = 1; ; attempt++) {
    try {
      const resp = await fetch(url)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const data = await resp.json()
      if (data.status === '1' && Array.isArray(data.result)) return data.result
      if (
        data.status === '0' &&
        /^no transactions found$/i.test(data.message) &&
        Array.isArray(data.result) &&
        data.result.length === 0
      ) {
        return []
      }
      if (!/rate limit|max calls/i.test(data.result)) {
        throw new TreasuryReceiptsUnavailable('Invalid treasury response from Etherscan')
      }
    } catch (error) {
      if (error instanceof TreasuryReceiptsUnavailable) throw error
      // Retry transient HTTP/network failures as well as API rate limits.
    }
    if (attempt >= 4) throw new TreasuryReceiptsUnavailable('Treasury traces unavailable')
    await new Promise((resolve) => setTimeout(resolve, 600 * attempt))
  }
}

async function loadReceipts(): Promise<TreasuryReceipt[]> {
  const apiKey = process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY
  if (!apiKey) throw new TreasuryReceiptsUnavailable('Etherscan API key missing')

  const traces: InternalTx[] = []
  let startBlock = 0
  while (true) {
    const page = await fetchPage(startBlock, apiKey)
    if (startBlock > 0 && Number(page[0]?.blockNumber) !== startBlock) {
      throw new TreasuryReceiptsUnavailable('Missing treasury trace boundary block')
    }
    if (page.length < PAGE_SIZE) {
      traces.push(...page)
      break
    }
    // Re-read the last block in full so a page boundary can't split a
    // renewal from its funding leg. Avoid the explorer's result-window cap.
    const nextBlock = Number(page[page.length - 1].blockNumber)
    if (!Number.isSafeInteger(nextBlock) || nextBlock <= startBlock) {
      throw new TreasuryReceiptsUnavailable('Incomplete treasury trace history')
    }
    traces.push(...page.filter((tx) => Number(tx.blockNumber) !== nextBlock))
    startBlock = nextBlock
  }
  return treasuryReceipts(traces, MOONDAO_ARBITRUM_TREASURY)
}

async function snapshot(): Promise<TreasuryReceipt[]> {
  if (memo && Date.now() - memo.fetchedAt < TTL_MS) return memo.receipts
  if (pending) return pending
  pending = loadReceipts()
  try {
    const receipts = await pending
    memo = { fetchedAt: Date.now(), receipts }
    return receipts
  } finally {
    pending = null
  }
}

export async function getTreasuryReceipts(
  startMs: number,
  endMs: number
): Promise<TreasuryReceipt[]> {
  try {
    const receipts = await snapshot()
    return receipts.filter((tx) => tx.timestamp >= startMs && tx.timestamp <= endMs)
  } catch (error) {
    if (error instanceof TreasuryReceiptsUnavailable) throw error
    throw new TreasuryReceiptsUnavailable('Invalid treasury trace history')
  }
}

export async function getSubscriptionReceipts(startMs: number, endMs: number) {
  const receipts = await getTreasuryReceipts(startMs, endMs)
  const fromContract = (address: string): TxRecord[] =>
    receipts
      .filter((tx) => tx.from.toLowerCase() === address.toLowerCase())
      .map(({ timestamp, valueETH, hash }) => ({ timestamp, valueETH, hash }))
  return { citizen: fromContract(CITIZEN_ADDRESS), team: fromContract(TEAM_ADDRESS) }
}

export interface CanonicalSubscriptionRevenue {
  startMs: number
  endMs: number
  citizen: {
    txCount: number
    totalETH: number
    totalUSD: number
    transactions: TxRecord[]
  }
  team: {
    txCount: number
    totalETH: number
    totalUSD: number
    transactions: TxRecord[]
  }
  totalETH: number
  totalUSD: number
  ethPriceUSD: number
  source: string
}

/**
 * Get canonical subscription revenue (Citizen + Team NFT mints) directed to the
 * Arbitrum treasury, for an arbitrary [startMs, endMs] window.
 */
export async function getCanonicalSubscriptionRevenue(
  startMs: number,
  endMs: number,
  ethPriceUSD: number
): Promise<CanonicalSubscriptionRevenue> {
  const { citizen: cit, team: tm } = await getSubscriptionReceipts(startMs, endMs)

  const citEth = cit.reduce((s, t) => s + t.valueETH, 0)
  const teamEth = tm.reduce((s, t) => s + t.valueETH, 0)

  return {
    startMs,
    endMs,
    citizen: {
      txCount: cit.length,
      totalETH: citEth,
      totalUSD: citEth * ethPriceUSD,
      transactions: cit,
    },
    team: {
      txCount: tm.length,
      totalETH: teamEth,
      totalUSD: teamEth * ethPriceUSD,
      transactions: tm,
    },
    totalETH: citEth + teamEth,
    totalUSD: (citEth + teamEth) * ethPriceUSD,
    ethPriceUSD,
    source: TREASURY_SOURCE,
  }
}
