import { CITIZEN_TABLE_NAMES } from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import { NativeTokenValue, useSuckers } from 'juice-sdk-react'
import { useCallback, useMemo, useState } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { transformEventData } from '@/lib/juicebox/transformEventData'
import useOmnichainSubgraphProjectEvents from '@/lib/juicebox/useOmnichainSubgraphProjectEvents'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { tokenSymbolText } from '@/lib/utils/strings'
import home from '@/components/home/citizen/CitizenHome.module.css'
import MissionActivityEvent from './MissionActivityEvent'
import styles from './Mission.module.css'

const MAX_CITIZEN_LOOKUP_ADDRESSES = 120

function isLikelyEthAddress(a: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(a)
}

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '—'
  if (amount >= 100_000) {
    return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  }
  if (amount >= 1) {
    return `$${amount.toLocaleString('en-US', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    })}`
  }
  return `$${amount.toLocaleString('en-US', {
    maximumFractionDigits: 4,
    minimumFractionDigits: 2,
  })}`
}

function weiToEthUsdLabel(wei: bigint | undefined, ethPrice: number | null): string | null {
  if (ethPrice == null || wei === undefined) return null
  const eth = Number(wei) / 1e18
  if (!Number.isFinite(eth)) return null
  return formatUsd(eth * ethPrice)
}

function contributorAddressForEvent(event: any): string | undefined {
  if (event.type === 'addToBalanceEvent') return event.from
  if (event.type === 'payEvent') return event.beneficiary
  return undefined
}

export default function MissionActivityList({
  selectedChain,
  tokenSymbol,
  projectId,
  /** Show only the first few, such as on the About tab. */
  limit,
}: {
  selectedChain: any
  tokenSymbol?: string
  projectId?: any
  limit?: number
}) {
  const { data: suckers } = useSuckers()
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  const {
    data: projectEventsQueryResult,
    isLoading: loadingEvents,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useOmnichainSubgraphProjectEvents({
    sucker: suckers?.find((s: any) => s.peerChainId === selectedChain.id),
    projectId,
  })

  const loadFailed = !!projectEventsQueryResult?.pages.some((page) => page.failed)

  const transformedEvents = useMemo(() => {
    const events: any[] = []
    for (const page of projectEventsQueryResult?.pages ?? []) {
      for (const raw of page.data.activityEvents.items) {
        const ev = transformEventData(raw)
        if (ev) {
          events.push(ev)
        }
      }
    }
    return events
  }, [projectEventsQueryResult?.pages])

  const contributorAddressesKey = useMemo(() => {
    const set = new Set<string>()
    for (const ev of transformedEvents) {
      const addr = contributorAddressForEvent(ev)
      if (addr && isLikelyEthAddress(addr)) {
        set.add(addr.toLowerCase())
      }
    }
    const list = [...set].sort()
    return list.slice(0, MAX_CITIZEN_LOOKUP_ADDRESSES).join(',')
  }, [transformedEvents])

  const citizenLookupStatement = useMemo(() => {
    const chainSlug = getChainSlug(selectedChain)
    const table = CITIZEN_TABLE_NAMES[chainSlug]
    if (!table || !contributorAddressesKey) return null
    const addresses = contributorAddressesKey.split(',').filter(Boolean)
    if (addresses.length === 0) return null
    const inList = addresses.map((a) => `'${a}'`).join(',')
    const blocked = [...BLOCKED_CITIZENS]
    const blockedClause = blocked.length > 0 ? ` AND id NOT IN (${blocked.join(',')})` : ''
    return `SELECT id, name, owner, image FROM ${table} WHERE LOWER(owner) IN (${inList})${blockedClause}`
  }, [selectedChain, contributorAddressesKey])

  const { data: citizenRows } = useTablelandQuery(citizenLookupStatement, {
    revalidateOnFocus: false,
  })

  const events = useMemo(
    () =>
      transformedEvents.flatMap((event) => {
        const what = describeEvent(event, tokenSymbol, ethPrice)
        if (!what) return []
        const address = contributorAddressForEvent(event)
        const citizen = address
          ? (citizenRows as any[] | undefined)?.find(
              (c) => c.owner?.toLowerCase() === address.toLowerCase()
            )
          : null
        return [{ event, what, address, citizen }]
      }),
    [transformedEvents, tokenSymbol, citizenRows, ethPrice]
  )
  const shown = limit ? events.slice(0, limit) : events

  const [isLoadingAll, setIsLoadingAll] = useState(false)

  const handleLoadAll = useCallback(async () => {
    if (!hasNextPage || isFetchingNextPage || isLoadingAll) return
    setIsLoadingAll(true)
    try {
      let res = await fetchNextPage()
      while (res.hasNextPage) {
        res = await fetchNextPage()
      }
    } catch (error) {
      console.error('Failed to load all project events', error)
    } finally {
      setIsLoadingAll(false)
    }
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, isLoadingAll])

  if (events.length === 0) {
    return (
      <div className={styles.notice} role="status">
        <p>
          {loadingEvents
            ? 'Loading contributions…'
            : loadFailed
            ? 'Contributions can’t be loaded right now.'
            : 'No contributions yet.'}
        </p>
        {!loadingEvents && loadFailed && (
          <button type="button" className={`${styles.small} mt-3`} onClick={() => refetch()}>
            Try again
          </button>
        )}
      </div>
    )
  }

  return (
    <div>
      <ul className={styles.rows}>
        {shown.map(({ event, what, address, citizen }, i) => (
          <MissionActivityEvent
            key={event.id + i}
            what={what}
            memo={event.type === 'payEvent' ? event.memo : undefined}
            address={address}
            citizen={citizen}
            timestamp={event.timestamp}
          />
        ))}
      </ul>
      {!limit && hasNextPage && (
        <div className={styles.more}>
          <button
            type="button"
            className={home.ghost}
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage || isLoadingAll}
          >
            {isFetchingNextPage && !isLoadingAll ? 'Loading…' : 'Load more'}
          </button>
          <button
            type="button"
            className={home.ghost}
            onClick={() => void handleLoadAll()}
            disabled={isFetchingNextPage || isLoadingAll}
          >
            {isLoadingAll ? 'Loading all…' : 'Load all'}
          </button>
        </div>
      )}
    </div>
  )
}

function ethText(event: any, ethPrice: number | null) {
  const usdLabel = weiToEthUsdLabel(event.amount?.value, ethPrice)
  return (
    <>
      <NativeTokenValue decimals={8} wei={event.amount.value} />
      {usdLabel != null && ` (~${usdLabel})`}
    </>
  )
}

/** What happened, in words that follow the person's name. Minting repeats a payment, so it's left out. */
function describeEvent(event: any, tokenSymbol: string | undefined, ethPrice: number | null) {
  switch (event.type) {
    case 'payEvent':
      return <>Contributed {ethText(event, ethPrice)}</>
    case 'addToBalanceEvent':
      return <>Added {ethText(event, ethPrice)} to the balance</>
    case 'deployErc20Event':
      return `The ${event.symbol} token was created`
    case 'projectCreateEvent':
      return 'The mission was created'
    case 'burnEvent':
      return `${event.amount.toFloat().toLocaleString('en-US')} ${tokenSymbolText({
        tokenSymbol,
        plural: event.amount.toFloat() > 1,
      })} burned`
    default:
      return null
  }
}
