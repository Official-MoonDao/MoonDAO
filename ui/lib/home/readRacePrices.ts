/** Server-side only. */
import { DEPRIZE_MINT_ADDRESSES } from 'const/config'
import { decodeFunctionResult, encodeFunctionData, parseAbi, type Hex } from 'viem'
import { MarketStage } from '@/lib/deprize/constants'
import { arbitrum } from '@/lib/rpc/chains'
import { jsonRpcWithFallback } from '@/lib/rpc/serverJsonRpc'

const RACE_ABI = parseAbi([
  'function marketOf(uint256 deprizeId) view returns (address)',
  'function stage() view returns (uint8)',
  'function calcMarginalPrice(uint8 outcomeTokenIndex) view returns (uint256)',
])

const TIMEOUT_MS = 3000

type RaceCall =
  | { functionName: 'marketOf'; args: [bigint] }
  | { functionName: 'stage' }
  | { functionName: 'calcMarginalPrice'; args: [number] }

async function read(to: string, call: RaceCall) {
  const data = encodeFunctionData({ abi: RACE_ABI, ...call } as any)
  const result: Hex = await jsonRpcWithFallback(arbitrum.id, 'eth_call', [{ to, data }, 'latest'], {
    timeoutMs: TIMEOUT_MS,
  })
  return decodeFunctionResult({
    abi: RACE_ABI,
    functionName: call.functionName,
    data: result,
  } as any)
}

/**
 * The chance the prize market gives each outcome, in percent. Null unless the
 * market is open. Throws when a read fails on every endpoint.
 */
export async function readRacePrices(deprizeId: number, outcomes: number) {
  const market = String(
    await read(DEPRIZE_MINT_ADDRESSES.arbitrum, {
      functionName: 'marketOf',
      args: [BigInt(deprizeId)],
    })
  )
  if (/^0x0+$/.test(market)) return null

  const [stage, ...prices] = await Promise.all([
    read(market, { functionName: 'stage' }),
    ...Array.from({ length: outcomes }, (_, i) =>
      read(market, { functionName: 'calcMarginalPrice', args: [i] })
    ),
  ])
  if (Number(stage) !== MarketStage.Running) return null
  // Prices are 64.64 fixed-point fractions of 1.
  return prices.map((price) => (Number(price) / 2 ** 64) * 100)
}
