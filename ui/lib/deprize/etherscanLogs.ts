/**
 * Etherscan V2 log fetch used by `/api/deprize/logs` and the DePrize
 * reconciliation job. One key covers every supported chain.
 */
import { parseAbiItem, toEventSelector, type AbiEvent } from 'viem'
import {
  BET_EVENT_SIGNATURE,
  FUNDING_EVENT_SIGNATURE,
  TRADE_EVENT_SIGNATURE,
} from './eventSignatures'

export type EtherscanLog = {
  address: string
  topics: string[]
  data: string
  blockNumber: string // hex
  timeStamp: string // hex seconds
  logIndex: string // hex
  transactionHash: string
}

export const ETHERSCAN_LOGS_PAGE = 1000
export const ETHERSCAN_LOGS_MAX_PAGES = 10
export const ETHERSCAN_SUPPORTED_CHAINS = new Set([1, 11155111, 42161, 421614])

// topic0 of the events the DePrize pages read. The public logs route serves
// only these, so the server key cannot be spent on arbitrary contracts' logs.
export const DEPRIZE_LOG_TOPICS = new Set(
  [BET_EVENT_SIGNATURE, TRADE_EVENT_SIGNATURE, FUNDING_EVENT_SIGNATURE].map((sig) =>
    toEventSelector(parseAbiItem(sig) as AbiEvent).toLowerCase()
  )
)

export function etherscanApiKey(): string | undefined {
  return (
    process.env.ETHERSCAN_API_KEY ||
    process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY ||
    process.env.ARBISCAN_API_KEY ||
    undefined
  )
}

export type ExplorerGet = (params: URLSearchParams) => Promise<any>

const explorerGet: ExplorerGet = async (params) => {
  const response = await fetch(`https://api.etherscan.io/v2/api?${params.toString()}`)
  return response.json()
}

// Etherscan's free plan allows 3 calls a second, and the rest of the site
// spends the same key, so spacing alone cannot rule out a refusal.
const CALL_GAP_MS = 400
const RETRY_WAITS_MS = [1000, 2000, 4000, 8000]
// All waits of one run together. The cron route is cut off after 60 seconds.
const RETRY_BUDGET_MS = 25_000

// Not the daily limit: waiting a few seconds does not lift that one.
function isShortRateLimit(json: any): boolean {
  return typeof json?.result === 'string' && /calls per sec|max rate limit/i.test(json.result)
}

/**
 * For a job that makes several calls in a row: leaves a gap between them, and
 * waits and tries again when Etherscan refuses one for coming too fast.
 */
export function createPacedExplorerGet({
  get = explorerGet,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
}: {
  get?: ExplorerGet
  sleep?: (ms: number) => Promise<void>
  now?: () => number
} = {}): ExplorerGet {
  let nextCallAt = 0
  let waited = 0
  return async (params) => {
    for (let attempt = 0; ; attempt++) {
      const gap = nextCallAt - now()
      if (gap > 0) await sleep(gap)
      nextCallAt = now() + CALL_GAP_MS
      const json = await get(params)
      const wait = RETRY_WAITS_MS[attempt]
      if (!isShortRateLimit(json) || !wait || waited + wait > RETRY_BUDGET_MS) return json
      waited += wait
      await sleep(wait)
    }
  }
}

export async function fetchEtherscanV2Logs(args: {
  chainId: number
  address: string
  fromBlock: number
  toBlock: number | 'latest'
  topic0: string
  topic1?: string
  apiKey: string
  get?: ExplorerGet
}): Promise<{ logs: EtherscanLog[]; truncated: boolean }> {
  const get = args.get ?? explorerGet
  const logs: EtherscanLog[] = []
  let truncated = false
  for (let page = 1; page <= ETHERSCAN_LOGS_MAX_PAGES; page++) {
    const params = new URLSearchParams({
      chainid: String(args.chainId),
      module: 'logs',
      action: 'getLogs',
      address: args.address,
      fromBlock: String(args.fromBlock),
      toBlock: String(args.toBlock),
      topic0: args.topic0,
      page: String(page),
      offset: String(ETHERSCAN_LOGS_PAGE),
      apikey: args.apiKey,
    })
    if (args.topic1) {
      params.set('topic0_1_opr', 'and')
      params.set('topic1', args.topic1)
    }
    const json = await get(params)
    if (json?.status !== '1') {
      if (typeof json?.message === 'string' && /no records/i.test(json.message)) break
      throw new Error(json?.result || json?.message || 'Explorer error')
    }
    const batch = Array.isArray(json.result) ? (json.result as EtherscanLog[]) : []
    logs.push(...batch)
    if (batch.length < ETHERSCAN_LOGS_PAGE) break
    if (page === ETHERSCAN_LOGS_MAX_PAGES) truncated = true
  }
  return { logs, truncated }
}

export async function fetchEtherscanBlockNumber(
  chainId: number,
  apiKey: string,
  get: ExplorerGet = explorerGet
): Promise<number> {
  const params = new URLSearchParams({
    chainid: String(chainId),
    module: 'proxy',
    action: 'eth_blockNumber',
    apikey: apiKey,
  })
  const json = await get(params)
  const hex = json?.result
  if (typeof hex !== 'string' || !/^0x[0-9a-fA-F]+$/.test(hex)) {
    // A refusal puts its reason in `result` and only "NOTOK" in `message`.
    throw new Error((typeof hex === 'string' && hex) || json?.message || 'block number unavailable')
  }
  const block = Number(BigInt(hex))
  if (!Number.isInteger(block) || block < 0) {
    throw new Error('block number unavailable')
  }
  return block
}
