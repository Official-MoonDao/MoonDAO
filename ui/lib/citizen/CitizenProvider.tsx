import { CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import { startTransition, useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { setIsCitizen } from '@/lib/analytics/ga4'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { useTablelandQuery } from '../swr/useTablelandQuery'
import { citizenRowToNFT } from '../tableland/convertRow'
import { getChainSlug } from '../thirdweb/chain'
import CitizenContext from './citizen-context'
import {
  fetchCitizenExpiresAt,
  getCachedCitizenExpiry,
  isSubscriptionExpired,
} from './citizenSubscription'
import { attachOwnProfile, isOffchainCitizen, useOwnPrivateProfile } from './privateProfile/client'

// Cache configuration
const CACHE_PREFIX = 'moondao_citizen_'
const CACHE_EXPIRY_MS = 5 * 60 * 1000 // 5 minutes
// How long to trust an optimistically-seeded citizen (just minted) before
// deferring to Tableland again. Indexing usually catches up within seconds.
const OPTIMISTIC_WINDOW_MS = 2 * 60 * 1000 // 2 minutes
const OPTIMISTIC_POLL_MS = 5000
// Longest session we bother arming an "your subscription just lapsed" timer
// for. Anything further out is picked up on the next page load.
const MAX_EXPIRY_TIMER_MS = 6 * 60 * 60 * 1000 // 6 hours

interface CachedCitizenData {
  data: any
  timestamp: number
  address: string
  chainId: number
}

// BigInt serialization helpers
const serializeBigInt = (obj: any): any => {
  if (obj === null || obj === undefined) return obj

  if (typeof obj === 'bigint') {
    return { __bigint: obj.toString() }
  }

  if (Array.isArray(obj)) {
    return obj.map(serializeBigInt)
  }

  if (typeof obj === 'object') {
    const serialized: any = {}
    for (const key in obj) {
      serialized[key] = serializeBigInt(obj[key])
    }
    return serialized
  }

  return obj
}

const deserializeBigInt = (obj: any): any => {
  if (obj === null || obj === undefined) return obj

  if (typeof obj === 'object' && obj.__bigint) {
    return BigInt(obj.__bigint)
  }

  if (Array.isArray(obj)) {
    return obj.map(deserializeBigInt)
  }

  if (typeof obj === 'object') {
    const deserialized: any = {}
    for (const key in obj) {
      deserialized[key] = deserializeBigInt(obj[key])
    }
    return deserialized
  }

  return obj
}

// Cache utility functions
const getCacheKey = (address: string, chainId: number) =>
  `${CACHE_PREFIX}${address.toLowerCase()}_${chainId}`

const getCachedCitizen = (address: string, chainId: number): any => {
  if (typeof window === 'undefined') return null

  try {
    const cacheKey = getCacheKey(address, chainId)
    const cached = localStorage.getItem(cacheKey)

    if (!cached) {
      return null
    }

    const parsedCache: CachedCitizenData = JSON.parse(cached)
    const now = Date.now()

    // Check if cache is expired
    if (now - parsedCache.timestamp > CACHE_EXPIRY_MS) {
      localStorage.removeItem(cacheKey)
      return null
    }

    // Verify cache matches current context (use case-insensitive comparison)
    if (
      parsedCache.address.toLowerCase() !== address.toLowerCase() ||
      parsedCache.chainId !== chainId
    ) {
      localStorage.removeItem(cacheKey)
      return null
    }
    return deserializeBigInt(parsedCache.data)
  } catch (error) {
    console.warn('Failed to load cached citizen data:', error)
    return null
  }
}

const setCachedCitizen = (address: string, chainId: number, data: any) => {
  if (typeof window === 'undefined') return

  try {
    const cacheKey = getCacheKey(address, chainId)
    const cacheData: CachedCitizenData = {
      data: serializeBigInt(data), // Serialize BigInt values
      timestamp: Date.now(),
      address: address.toLowerCase(), // Store normalized address
      chainId,
    }

    localStorage.setItem(cacheKey, JSON.stringify(cacheData))
  } catch (error) {
    console.warn('Failed to cache citizen data:', error)
  }
}

const clearExpiredCache = () => {
  if (typeof window === 'undefined') return

  try {
    const now = Date.now()
    const keysToRemove: string[] = []

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) {
        try {
          const cached = localStorage.getItem(key)
          if (cached) {
            const parsedCache: CachedCitizenData = JSON.parse(cached)
            if (now - parsedCache.timestamp > CACHE_EXPIRY_MS) {
              keysToRemove.push(key)
            }
          }
        } catch {
          keysToRemove.push(key)
        }
      }
    }

    keysToRemove.forEach((key) => localStorage.removeItem(key))
  } catch (error) {
    console.warn('Failed to clear expired cache:', error)
  }
}

// Clear all citizen cache entries (used on logout)
export const clearAllCitizenCache = () => {
  if (typeof window === 'undefined') return

  try {
    const keysToRemove: string[] = []

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key)
      }
    }

    keysToRemove.forEach((key) => localStorage.removeItem(key))
  } catch (error) {
    console.warn('Failed to clear all citizen cache:', error)
  }
}

export default function CitizenProvider({ selectedChain, children, mock = false }: any) {
  const [tableCitizen, setCitizen] = useState<any>()
  // A hidden profile sits beside the public record. See `attachOwnProfile`.
  const ownProfile = useOwnPrivateProfile(!mock && isOffchainCitizen(tableCitizen))
  const citizen = useMemo(
    () => attachOwnProfile(tableCitizen, ownProfile),
    [tableCitizen, ownProfile]
  )
  const [isLoading, setIsLoading] = useState<boolean>(false)
  // While true, a freshly-minted citizen is being trusted optimistically and we
  // poll Tableland until the real record shows up (see OPTIMISTIC_WINDOW_MS).
  const [optimisticActive, setOptimisticActive] = useState(false)
  const optimisticUntilRef = useRef(0)
  const optimisticTimerRef = useRef<NodeJS.Timeout | null>(null)
  const reportedCitizen = useRef<'true' | 'false' | null>(null)
  const account = useActiveAccount()
  const { authenticated, user } = usePrivyAccount()
  const hasLoadedNonDefaultCache = useRef(false)
  // Mirror of `citizen` readable inside effects without adding it to their
  // dependency arrays (doing so would re-run the data effect after every
  // setCitizen and loop, since citizenRowToNFT returns a new object each time).
  const citizenRef = useRef<any>()
  useEffect(() => {
    citizenRef.current = citizen
  }, [citizen])

  const address = account?.address
  const chainId = selectedChain?.id
  const chainSlug = getChainSlug(selectedChain)
  const isDefaultChain = chainId === DEFAULT_CHAIN_V5.id

  // Reset cache loading flag when address or chain changes
  useEffect(() => {
    hasLoadedNonDefaultCache.current = false
    optimisticUntilRef.current = 0
    startTransition(() => setOptimisticActive(false))
    if (optimisticTimerRef.current) {
      clearTimeout(optimisticTimerRef.current)
      optimisticTimerRef.current = null
    }
  }, [address, chainId])

  // Load cached data immediately when address/chain are available
  useEffect(() => {
    if (mock) {
      startTransition(() => setCitizen(mock))
      return
    }

    // Only need address for cache loading
    if (!address) {
      return
    }

    // Clear expired cache on load
    clearExpiredCache()

    const cacheChainId = isDefaultChain ? chainId : DEFAULT_CHAIN_V5.id
    const cachedData = getCachedCitizen(address, cacheChainId)

    if (cachedData) {
      // Sync the ref immediately so the data effect (which runs later in this
      // same commit) can see the cached citizen even before React re-renders.
      // Without this, a same-tick Tableland error would set isLoading=true and
      // never clear it, because the data effect doesn't re-run on `citizen`.
      citizenRef.current = cachedData
      startTransition(() => setCitizen(cachedData))
    } else {
      // If the in-memory citizen belongs to a different wallet (wallet switch
      // with no cache for the new address), drop it. Otherwise the data
      // effect's error branch reads citizenRef and treats the new wallet as
      // a citizen because the old wallet's NFT is still there.
      const existing = citizenRef.current
      const existingOwner = typeof existing?.owner === 'string' ? existing.owner : ''
      if (existingOwner && existingOwner.toLowerCase() !== address.toLowerCase()) {
        citizenRef.current = undefined
        startTransition(() => setCitizen(undefined))
      }
      if (authenticated && user && isDefaultChain) {
        startTransition(() => setIsLoading(true))
      } else if (authenticated && user && !isDefaultChain) {
        startTransition(() => setIsLoading(false))
      }
    }
  }, [address, chainId, mock, isDefaultChain, authenticated, user])

  // Only query for citizens on DEFAULT_CHAIN
  const statement =
    mock || !authenticated || !user || !address || !chainId || !isDefaultChain
      ? null
      : `SELECT * FROM ${CITIZEN_TABLE_NAMES[chainSlug]} WHERE owner = '${address?.toLowerCase()}'`

  const {
    data: citizenData,
    isLoading: isLoadingQuery,
    error: citizenQueryError,
    mutate,
  } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
    // Poll while we're optimistically trusting a just-minted citizen so the
    // real Tableland row replaces the seed as soon as it's indexed.
    refreshInterval: optimisticActive ? OPTIMISTIC_POLL_MS : 0,
  })

  // Optimistically mark the wallet as a citizen right after minting. Updates
  // state + cache immediately and kicks off a refetch; the empty-result branch
  // below won't clobber this until OPTIMISTIC_WINDOW_MS elapses.
  const seedCitizen = useCallback(
    (nft: any) => {
      if (!nft) return
      setIsCitizen(true)
      optimisticUntilRef.current = Date.now() + OPTIMISTIC_WINDOW_MS
      setOptimisticActive(true)
      setCitizen(nft)
      if (address) {
        setCachedCitizen(address, DEFAULT_CHAIN_V5.id, nft)
      }
      mutate()
      // Set up a timer to expire the optimistic window, independently of effect re-runs
      if (optimisticTimerRef.current) {
        clearTimeout(optimisticTimerRef.current)
      }
      optimisticTimerRef.current = setTimeout(() => {
        setOptimisticActive(false)
        optimisticUntilRef.current = 0
        optimisticTimerRef.current = null
      }, OPTIMISTIC_WINDOW_MS)
    },
    [address, mutate]
  )

  const updateCitizen = useCallback(
    (row: any) => {
      const nft = citizenRowToNFT(row)
      setCitizen(nft)
      if (address) setCachedCitizen(address, DEFAULT_CHAIN_V5.id, nft)
      // Refetching here could bring back the old row from the CDN.
      void mutate([row], { revalidate: false })
    },
    [address, mutate]
  )

  // Update citizen state when data changes
  useEffect(() => {
    if (mock) return
    if (!authenticated || !user || !address || !chainId) {
      setIsLoading(false)
      hasLoadedNonDefaultCache.current = false
      return
    }

    if (!isDefaultChain) {
      // Only load from cache once per address/chain change
      if (!hasLoadedNonDefaultCache.current) {
        const defaultChainCache = getCachedCitizen(address, DEFAULT_CHAIN_V5.id)
        if (defaultChainCache) {
          setCitizen(defaultChainCache)
        }
        hasLoadedNonDefaultCache.current = true
      }
      setIsLoading(false)
      return
    }

    // Reset the flag when switching to default chain
    hasLoadedNonDefaultCache.current = false

    if (isLoadingQuery) {
      setIsLoading(true)
      return
    }

    // A failed query (Tableland 429/5xx, our own API rate limit, network blip)
    // is NOT evidence the user isn't a citizen. Treating it as such used to
    // set citizen=undefined and poison the localStorage cache, which made
    // /dashboard bounce the user to / and back in a loop — each bounce
    // remounting the whole page and re-firing hundreds of RPC calls until the
    // tab froze. On error: keep the last-known citizen (from cache or a prior
    // successful query) and, if we have none, stay in "loading" while SWR
    // retries in the background so route guards don't redirect on unknown.
    if (citizenQueryError && !citizenData) {
      setIsLoading(!citizenRef.current)
      return
    }

    setIsLoading(false)

    if (!citizenData || citizenData.length === 0) {
      // A freshly-minted citizen may not be indexed by Tableland yet — keep the
      // optimistic seed (and keep polling) until the window elapses.
      if (optimisticActive) {
        if (Date.now() < optimisticUntilRef.current) {
          return
        }
        setOptimisticActive(false)
        optimisticUntilRef.current = 0
      }
      setCitizen(undefined)
      setCachedCitizen(address || '', chainId, undefined)
      return
    }

    const nft = citizenRowToNFT(citizenData?.[0])
    setCitizen(nft)
    setCachedCitizen(address || '', chainId, nft)
    if (optimisticActive) {
      setOptimisticActive(false)
      optimisticUntilRef.current = 0
      if (optimisticTimerRef.current) {
        clearTimeout(optimisticTimerRef.current)
        optimisticTimerRef.current = null
      }
    }
  }, [
    citizenData,
    isLoadingQuery,
    citizenQueryError,
    authenticated,
    user,
    address,
    chainId,
    chainSlug,
    mock,
    isDefaultChain,
    optimisticActive,
  ])

  useEffect(() => {
    if (mock) return

    if (!authenticated) {
      setCitizen(undefined)
      setIsLoading(false)
      hasLoadedNonDefaultCache.current = false
      // Drop any optimistic seed so re-authenticating doesn't resurrect the
      // just-minted state (or keep Tableland polling alive via refreshInterval).
      optimisticUntilRef.current = 0
      setOptimisticActive(false)
      if (optimisticTimerRef.current) {
        clearTimeout(optimisticTimerRef.current)
        optimisticTimerRef.current = null
      }
    }
  }, [authenticated, mock])

  // Ownership check settled: string "true" / "false" for the Citizens audience.
  // A query error is not a "no", so the property stays at the last known value.
  useEffect(() => {
    if (mock) {
      if (reportedCitizen.current !== 'true') {
        reportedCitizen.current = 'true'
        setIsCitizen(true)
      }
      return
    }
    if (!authenticated) {
      if (reportedCitizen.current === 'true') {
        reportedCitizen.current = 'false'
        setIsCitizen(false)
      }
      return
    }
    if (!address) return
    if (citizen || optimisticActive) {
      if (reportedCitizen.current !== 'true') {
        reportedCitizen.current = 'true'
        setIsCitizen(true)
      }
      return
    }
    if (isLoading || isLoadingQuery || citizenQueryError) return
    if (reportedCitizen.current !== 'false') {
      reportedCitizen.current = 'false'
      setIsCitizen(false)
    }
  }, [
    mock,
    authenticated,
    address,
    citizen,
    optimisticActive,
    isLoading,
    isLoadingQuery,
    citizenQueryError,
  ])

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (optimisticTimerRef.current) {
        clearTimeout(optimisticTimerRef.current)
      }
    }
  }, [])

  // --- Subscription expiration ---------------------------------------------
  // Owning the NFT isn't enough: citizenship is a subscription and a lapsed one
  // must close every gated feature. `undefined` means "not checked yet", `null`
  // means "couldn't read it" — both are treated as unexpired so an RPC blip
  // never locks a paid-up citizen out.
  const [expiresAt, setExpiresAt] = useState<number | null | undefined>(undefined)
  const [, setExpirationTick] = useState(0)
  const citizenTokenId = citizen?.metadata?.id != null ? String(citizen.metadata.id) : ''
  const expiryTokenRef = useRef('')

  useEffect(() => {
    if (mock) {
      setExpiresAt(null)
      return
    }

    if (!citizenTokenId) {
      expiryTokenRef.current = ''
      setExpiresAt(undefined)
      return
    }

    // Read the cache synchronously so a returning citizen doesn't flash
    // through a "loading" state on every mount.
    if (expiryTokenRef.current !== citizenTokenId) {
      expiryTokenRef.current = citizenTokenId
      setExpiresAt(getCachedCitizenExpiry(citizenTokenId))
    }

    // Then always confirm it on chain. A date read while a free month was still
    // being set up is a full year out. `optimisticActive` is a dependency so a
    // new citizen's date is read again once the mint has settled.
    let cancelled = false
    const keepKnown = () => setExpiresAt((known) => (known === undefined ? null : known))
    fetchCitizenExpiresAt(citizenTokenId, DEFAULT_CHAIN_V5, { fresh: true })
      .then((value) => {
        if (cancelled) return
        if (value === null) keepKnown()
        else setExpiresAt(value)
      })
      .catch(() => {
        if (!cancelled) keepKnown()
      })

    return () => {
      cancelled = true
    }
  }, [citizenTokenId, mock, optimisticActive])

  // Re-render the moment a subscription lapses mid-session.
  useEffect(() => {
    if (typeof expiresAt !== 'number') return
    const msUntilExpiry = expiresAt * 1000 - Date.now()
    if (msUntilExpiry <= 0 || msUntilExpiry > MAX_EXPIRY_TIMER_MS) return
    const timer = setTimeout(() => setExpirationTick((tick) => tick + 1), msUntilExpiry + 1000)
    return () => clearTimeout(timer)
  }, [expiresAt])

  const isExpired = isSubscriptionExpired(expiresAt)
  // A citizen we've found but not yet resolved an expiration for. Callers must
  // keep waiting rather than act on a citizenship that may already be lapsed.
  const isExpirationPending = !mock && !!citizenTokenId && expiresAt === undefined

  const [isRenewalModalOpen, setIsRenewalModalOpen] = useState(false)
  const openRenewalModal = useCallback(() => setIsRenewalModalOpen(true), [])
  const closeRenewalModal = useCallback(() => setIsRenewalModalOpen(false), [])

  useEffect(() => {
    if (!isExpired) setIsRenewalModalOpen(false)
  }, [isExpired])

  const contextValue = useMemo(
    () => ({
      citizen: isExpired ? undefined : citizen,
      expiredCitizen: isExpired ? citizen : undefined,
      isExpired,
      subscriptionExpiresAt: typeof expiresAt === 'number' ? expiresAt : undefined,
      setCitizen,
      seedCitizen,
      updateCitizen,
      // The query counts on its own: a page's effects run before the one above that
      // turns `isLoading` on, and would act on a lookup that has only just started.
      isLoading: isLoading || isLoadingQuery || isExpirationPending,
      lookupFailed: Boolean(citizenQueryError),
      retryLookup: async () => {
        await mutate()
      },
      isRenewalModalOpen,
      openRenewalModal,
      closeRenewalModal,
    }),
    [
      citizen,
      isExpired,
      expiresAt,
      seedCitizen,
      updateCitizen,
      isLoading,
      isLoadingQuery,
      citizenQueryError,
      mutate,
      isExpirationPending,
      isRenewalModalOpen,
      openRenewalModal,
      closeRenewalModal,
    ]
  )

  return <CitizenContext.Provider value={contextValue}>{children}</CitizenContext.Provider>
}
