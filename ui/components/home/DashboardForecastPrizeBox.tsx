import DePrizeRegistryABI from 'const/abis/DePrizeRegistry.json'
import { DEFAULT_CHAIN_V5, DEPRIZE_REGISTRY_ADDRESSES, FORECASTS_TABLE_NAMES } from 'const/config'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getContract } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import {
  listedOpenPrizeIds,
  shapeForecastRows,
  shapeOpenPrizeRows,
  shouldShowForecastPrizeBox,
  type ForecastPrizeRow,
} from '@/lib/dashboard/forecastPrizeBox'
import { DePrizeState } from '@/lib/deprize/lifecycle'
import { deprizeReadChain, deprizeReadClient, rpcRead } from '@/lib/deprize/read'
import { tablelandQueryEndpoint } from '@/lib/tableland/endpoint'
import { getChainSlug } from '@/lib/thirdweb/chain'

const ADDRESS_RE = /^0x[a-f0-9]{40}$/

async function loadForecastRows(address: string, chainSlug: string): Promise<ForecastPrizeRow[]> {
  const tableName = FORECASTS_TABLE_NAMES[chainSlug]
  if (!tableName) return []
  const statement = `SELECT voteId, vote, timestamp FROM ${tableName} WHERE address = '${address}'`
  const response = await fetch(
    `${tablelandQueryEndpoint(DEFAULT_CHAIN_V5.id)}?statement=${encodeURIComponent(statement)}`
  )
  if (!response.ok) return []
  const rows = await response.json()
  if (!Array.isArray(rows)) return []
  return shapeForecastRows(rows, chainSlug)
}

async function loadOpenPrizeRows(chainSlug: string): Promise<ForecastPrizeRow[]> {
  const registryAddress = DEPRIZE_REGISTRY_ADDRESSES[chainSlug]
  if (!registryAddress) return []
  const registry = getContract({
    client: deprizeReadClient,
    chain: deprizeReadChain(DEFAULT_CHAIN_V5.id),
    address: registryAddress,
    abi: DePrizeRegistryABI as any,
  })
  const open: Array<{ deprizeId: number }> = []
  for (const deprizeId of listedOpenPrizeIds(chainSlug)) {
    try {
      const state = Number(
        await rpcRead<bigint | number>({
          contract: registry,
          method: 'state' as string,
          params: [BigInt(deprizeId)],
        })
      )
      if (state === DePrizeState.OPEN) open.push({ deprizeId })
    } catch {
      // A failed read must not invent an open prize.
    }
  }
  return shapeOpenPrizeRows(open, chainSlug)
}

export default function DashboardForecastPrizeBox() {
  const account = useActiveAccount()
  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const [forecasts, setForecasts] = useState<ForecastPrizeRow[]>([])
  const [openPrizes, setOpenPrizes] = useState<ForecastPrizeRow[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const address = account?.address?.toLowerCase() ?? ''
    setReady(false)
    ;(async () => {
      let nextForecasts: ForecastPrizeRow[] = []
      let nextPrizes: ForecastPrizeRow[] = []
      try {
        if (ADDRESS_RE.test(address)) {
          nextForecasts = await loadForecastRows(address, chainSlug)
        }
      } catch {
        nextForecasts = []
      }
      try {
        nextPrizes = await loadOpenPrizeRows(chainSlug)
      } catch {
        nextPrizes = []
      }
      if (cancelled) return
      setForecasts(nextForecasts)
      setOpenPrizes(nextPrizes)
      setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [account?.address, chainSlug])

  if (!ready || !shouldShowForecastPrizeBox({ forecasts, openPrizes })) return null

  return (
    <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 flex-shrink-0">
      <div className="mb-3">
        <p className="text-white text-sm font-semibold">Forecasts and prizes</p>
        <p className="text-white/45 text-xs mt-0.5">
          Your free forecasts and the prizes that are open
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {forecasts.map((row) => (
          <Link
            key={`forecast-${row.deprizeId}`}
            href={row.href}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 hover:border-white/20 transition-colors"
          >
            <span className="text-white text-sm truncate">{row.title}</span>
            <span className="text-blue-300 text-xs font-medium whitespace-nowrap">
              Free forecast
            </span>
          </Link>
        ))}
        {openPrizes.map((row) => (
          <Link
            key={`prize-${row.deprizeId}`}
            href={row.href}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 hover:border-white/20 transition-colors"
          >
            <span className="text-white text-sm truncate">{row.title}</span>
            <span className="text-teal-300 text-xs font-medium whitespace-nowrap">Open prize</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
