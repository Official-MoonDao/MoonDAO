/**
 * Centralized Citizen Data Service
 *
 * Single source of truth for fetching and validating citizen data with location information.
 * Uses batched RPC calls to efficiently check subscription status and avoid rate limiting.
 */
import CitizenABI from 'const/abis/Citizen.json'
import CitizenTableABI from 'const/abis/CitizenTable.json'
import { CITIZEN_ADDRESSES, CITIZEN_TABLE_NAMES, CITIZEN_TABLE_ADDRESSES } from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import { Chain, getContract, NFT, readContract } from 'thirdweb'
import { mergePrivateProfiles } from '@/lib/citizen/privateProfile/read'
import { CitizenLocationData, GroupedLocationData } from '@/lib/network/types'
import { CitizenRow, citizenRowToNFT } from '@/lib/tableland/convertRow'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { getAttribute } from '@/lib/utils/nft'

export type SubscriptionValidationResult = {
  id: string | number
  expiresAt: bigint
  isValid: boolean
}

/**
 * Batch check subscription expiration for multiple citizens
 * Uses Thirdweb Engine API for efficient multicall
 */
export async function batchCheckSubscriptions(
  citizenIds: Array<string | number>,
  citizenContractAddress: string,
  chainId: number,
  options: {
    onProgress?: (completed: number, total: number) => void
  } = {}
): Promise<Map<string | number, SubscriptionValidationResult>> {
  const { onProgress } = options
  const now = Math.floor(Date.now() / 1000)
  const resultMap = new Map<string | number, SubscriptionValidationResult>()

  if (citizenIds.length === 0) {
    return resultMap
  }

  try {
    onProgress?.(0, citizenIds.length)

    // Use Engine API for efficient multicall - single HTTP request
    const { engineBatchRead } = await import('@/lib/thirdweb/engine')
    const results = await engineBatchRead<string>(
      citizenContractAddress,
      'expiresAt',
      citizenIds.map((id) => [id]),
      CitizenABI,
      chainId
    )

    // Process results
    results.forEach((expiresAtHex, index) => {
      try {
        const id = citizenIds[index]
        const expiresAt = BigInt(expiresAtHex)
        const isValid = Number(expiresAt.toString()) > now

        resultMap.set(id, {
          id,
          expiresAt,
          isValid,
        })
      } catch (error) {
        console.warn(`Failed to parse subscription for citizen ${citizenIds[index]}:`, error)
      }
    })

    onProgress?.(citizenIds.length, citizenIds.length)
  } catch (error) {
    console.error('Failed to batch check subscriptions:', error)
  }

  return resultMap
}

// Deterministic pseudo-random value in [0,1) from a numeric seed. Seeding by
// citizen ID keeps each pin in the same spot across rebuilds (no jumping)
// while producing a genuinely random-looking scatter with no visible pattern.
function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Randomly place Antarctica-bound citizens across the continental interior.
 * Latitude is kept between -79° and -86° so points stay on the landmass/ice
 * shelves rather than the surrounding ocean.
 */
function scatterAntarctica(id: string | number): { lat: number; lng: number } {
  const n = Math.abs(Number(id) || 0) + 1
  const lat = -79 - seededRandom(n * 12.9898) * 7
  const lng = seededRandom(n * 78.233) * 360 - 180
  return { lat, lng }
}

// One-time coordinate table for the legacy citizens whose location was stored
// as plain text before geocoding existed at mint/edit time. This is a closed,
// historical set — every new save goes through the geocoder and stores
// coordinates — so a static lookup keeps the map correct even if the runtime
// geocoder is unavailable (e.g. restricted API key at build time).
//
// `formattedAddress` must end with the country name so that
// `countUniqueCountries` (which takes the last comma-separated segment) can
// extract it correctly. Without this, US sub-region strings like "ca" or
// "texas" are each counted as a separate country, inflating the stat.
const LEGACY_LOCATION_COORDS: {
  [key: string]: { lat: number; lng: number; formattedAddress: string }
} = {
  'santa cruz, ca': { lat: 36.9741, lng: -122.0308, formattedAddress: 'Santa Cruz, CA, USA' },
  'brownsville, texas, usa': {
    lat: 25.9018,
    lng: -97.4975,
    formattedAddress: 'Brownsville, TX, USA',
  },
  'winter park, fl usa': {
    lat: 28.6,
    lng: -81.3392,
    formattedAddress: 'Winter Park, FL, USA',
  },
  'charleston, sc': { lat: 32.7765, lng: -79.9311, formattedAddress: 'Charleston, SC, USA' },
  'austin, texas': { lat: 30.2672, lng: -97.7431, formattedAddress: 'Austin, TX, USA' },
  'san francisco, ca': {
    lat: 37.7749,
    lng: -122.4194,
    formattedAddress: 'San Francisco, CA, USA',
  },
  'houston, texas': { lat: 29.7604, lng: -95.3698, formattedAddress: 'Houston, TX, USA' },
  'raleigh, north carolina': {
    lat: 35.7796,
    lng: -78.6382,
    formattedAddress: 'Raleigh, NC, USA',
  },
  'phoenix, usa': { lat: 33.4484, lng: -112.074, formattedAddress: 'Phoenix, AZ, USA' },
  'washington, d.c.': {
    lat: 38.9072,
    lng: -77.0369,
    formattedAddress: 'Washington, D.C., USA',
  },
  'washington, dc': { lat: 38.9072, lng: -77.0369, formattedAddress: 'Washington, D.C., USA' },
  'i live/ work between la serena, chile and taos, new mexico': {
    lat: -29.9027,
    lng: -71.2519,
    formattedAddress: 'La Serena, Coquimbo Region, Chile',
  },
  'colorado springs, colorado, united states': {
    lat: 38.8339,
    lng: -104.8214,
    formattedAddress: 'Colorado Springs, CO, USA',
  },
  'roatán, honduras': {
    lat: 16.3217,
    lng: -86.5366,
    formattedAddress: 'Roatán, Islas de la Bahía, Honduras',
  },
  'prospera, roatan honduras': {
    lat: 16.4093,
    lng: -86.418,
    formattedAddress: 'Roatán, Islas de la Bahía, Honduras',
  },
  'new jersey, usa': { lat: 40.0583, lng: -74.4057, formattedAddress: 'New Jersey, USA' },
  'baltimore county, maryland': {
    lat: 39.4432,
    lng: -76.6068,
    formattedAddress: 'Baltimore County, MD, USA',
  },
  'paris, france': { lat: 48.8566, lng: 2.3522, formattedAddress: 'Paris, France' },
}

type ParsedLocation = {
  // Human-readable place name ('' when there is no real location)
  name: string
  // Real coordinates, or null when none are stored
  lat: number | null
  lng: number | null
}

function isAntarcticaName(name: string): boolean {
  const lower = name.trim().toLowerCase()
  return lower === 'antarctica' || lower === 'antartica'
}

// (0,0) is the geocode-failure fallback and sits in the ocean; (-90,0) is the
// legacy "no location" sentinel. Neither represents a real location.
function isSentinelCoord(lat: number, lng: number): boolean {
  return (lat === -90 && lng === 0) || (lat === 0 && lng === 0)
}

/**
 * Parse a citizen's stored location attribute into a place name and, when
 * available, real coordinates. Handles all three historical storage formats:
 *  - JSON object string: {"lat":..,"lng":..,"name":".."} (geocoded)
 *  - JSON-encoded plain string: "Austin, Texas" (legacy, name only)
 *  - raw plain text: Austin, Texas (legacy, name only)
 */
export function parseLocationData(citizenLocation: string | undefined): ParsedLocation {
  if (!citizenLocation || citizenLocation.trim() === '') {
    return { name: '', lat: null, lng: null }
  }

  const trimmed = citizenLocation.trim()

  // Geocoded JSON object with coordinates
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed)
      const name = typeof parsed.name === 'string' ? parsed.name.trim() : ''
      const lat = typeof parsed.lat === 'number' ? parsed.lat : null
      const lng = typeof parsed.lng === 'number' ? parsed.lng : null

      if (lat === null || lng === null || isSentinelCoord(lat, lng)) {
        // No usable coordinates — keep the name so we can geocode it later,
        // unless it's just the Antarctica placeholder
        return { name: isAntarcticaName(name) ? '' : name, lat: null, lng: null }
      }

      return { name, lat, lng }
    } catch (error) {
      console.error('Failed to parse location JSON:', error)
      return { name: '', lat: null, lng: null }
    }
  }

  // Legacy JSON-encoded plain string, e.g. '"Austin, Texas"'
  if (trimmed.startsWith('"')) {
    try {
      const unquoted = JSON.parse(trimmed)
      const name = typeof unquoted === 'string' ? unquoted.trim() : ''
      return { name: isAntarcticaName(name) ? '' : name, lat: null, lng: null }
    } catch {
      // Fall through to raw-text handling
    }
  }

  // Legacy raw plain text
  return { name: isAntarcticaName(trimmed) ? '' : trimmed, lat: null, lng: null }
}

// Cache geocode lookups across the request (and across ISR revalidations on a
// warm serverless instance) so we don't re-hit the Google API for the same
// place name on every map rebuild.
const geocodeCache = new Map<
  string,
  { lat: number; lng: number; name: string } | null
>()

/**
 * Geocode a plain-text place name server-side via the Google Maps API.
 * Returns null when the location can't be resolved or no API key is set.
 */
async function geocodeLocationText(
  text: string
): Promise<{ lat: number; lng: number; name: string } | null> {
  const key = text.trim().toLowerCase()
  if (key === '') return null
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null

  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    geocodeCache.set(key, null)
    return null
  }

  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
        text
      )}&key=${apiKey}`
    )
    const data = await res.json()
    const result = data?.results?.[0]
    if (result?.geometry?.location) {
      const geo = {
        lat: result.geometry.location.lat,
        lng: result.geometry.location.lng,
        name: result.formatted_address || text,
      }
      geocodeCache.set(key, geo)
      return geo
    }
  } catch (error) {
    console.error(`Failed to geocode "${text}":`, error)
  }

  geocodeCache.set(key, null)
  return null
}

/**
 * Extract country from formatted address
 */
function extractCountryFromAddress(formattedAddress: string): string {
  if (!formattedAddress || formattedAddress === 'Antarctica') {
    return 'Antarctica'
  }

  const parts = formattedAddress.split(',').map((part) => part.trim())
  if (parts.length === 0) return 'Unknown'

  const country = parts[parts.length - 1]

  const countryMappings: { [key: string]: string } = {
    USA: 'United States',
    US: 'United States',
    UK: 'United Kingdom',
    UAE: 'United Arab Emirates',
  }

  return countryMappings[country] || country
}

// Geocoders return slightly different city-center coords for the same place
// (and legacy text locations use a 4-decimal lookup). Exact lat/lng keys then
// create overlapping globe pins — e.g. Washington, DC shows Antonio + Amanda
// at the legacy point while Kirby sits ~10m away on a second pin. 3 decimals
// is ~111m, enough to merge that jitter without collapsing distinct cities.
export function locationGroupKey(lat: number, lng: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}`
}

/**
 * Group citizens by location coordinates
 */
function groupCitizensByLocation(
  citizensLocationData: CitizenLocationData[]
): GroupedLocationData[] {
  const locationMap = new Map<string, GroupedLocationData>()

  for (const citizen of citizensLocationData) {
    const key = locationGroupKey(citizen.lat, citizen.lng)

    if (!locationMap.has(key)) {
      locationMap.set(key, {
        citizens: [citizen],
        names: [citizen.name],
        formattedAddress: citizen.formattedAddress,
        lat: citizen.lat,
        lng: citizen.lng,
        color: '#5556eb',
        size: 0.01,
      })
    } else {
      const existing = locationMap.get(key)!
      existing.names.push(citizen.name)
      existing.citizens.push(citizen)
    }
  }

  // Calculate colors and sizes based on number of citizens at location
  return Array.from(locationMap.values()).map((entry) => ({
    ...entry,
    color:
      entry.citizens.length > 3 ? '#6a3d79' : entry.citizens.length > 1 ? '#5e4dbf' : '#5556eb',
    size: entry.citizens.length > 1 ? Math.min(entry.citizens.length * 0.01, 0.4) : 0.01,
  }))
}

/**
 * Fetch a single citizen by ID efficiently
 * Used for citizen profile pages to avoid querying all citizens
 */
export async function fetchCitizenById(
  chain: Chain,
  citizenId: string | number
): Promise<NFT | null> {
  const chainSlug = getChainSlug(chain)

  try {
    let citizenTableName = CITIZEN_TABLE_NAMES[chainSlug]
    if (!citizenTableName && CITIZEN_TABLE_ADDRESSES[chainSlug]) {
      const citizenTableContract = getContract({
        client: serverClient,
        address: CITIZEN_TABLE_ADDRESSES[chainSlug],
        chain,
        abi: CitizenTableABI as any,
      })
      citizenTableName = (await readContract({
        contract: citizenTableContract,
        method: 'getTableName',
      })) as string
    }

    if (!citizenTableName) {
      console.error('Citizen table name not found')
      return null
    }

    const citizenStatement = `SELECT * FROM ${citizenTableName} WHERE id = ${citizenId}`
    const citizenRows: any = await mergePrivateProfiles(
      (await queryTable(chain, citizenStatement)) ?? []
    )

    if (citizenRows.length === 0 || BLOCKED_CITIZENS.has(Number(citizenId))) {
      return null
    }

    const citizen = citizenRowToNFT(citizenRows[0] as CitizenRow)
    return citizen
  } catch (error) {
    console.error(`Error fetching citizen ${citizenId}:`, error)
    return null
  }
}

/**
 * Main entry point: Fetch all citizens with location data and valid subscriptions
 * This is the single source of truth for citizen location data
 */
export async function fetchCitizensWithLocation(
  chain: Chain,
  options: {
    onProgress?: (step: string, completed: number, total: number) => void
  } = {}
): Promise<GroupedLocationData[]> {
  const { onProgress } = options

  try {
    const chainSlug = getChainSlug(chain)

    onProgress?.('Fetching citizen table name', 0, 5)

    // Get citizen table name
    let citizenTableName = CITIZEN_TABLE_NAMES[chainSlug]
    if (!citizenTableName && CITIZEN_TABLE_ADDRESSES[chainSlug]) {
      const citizenTableContract = getContract({
        client: serverClient,
        address: CITIZEN_TABLE_ADDRESSES[chainSlug],
        chain,
        abi: CitizenTableABI as any,
      })
      citizenTableName = (await readContract({
        contract: citizenTableContract,
        method: 'getTableName',
      })) as string
    }

    if (!citizenTableName) {
      console.error('Citizen table name not found')
      return []
    }

    onProgress?.('Querying citizen table', 1, 5)

    // Fetch all citizens from tableland, excluding deleted/blank profiles:
    // view='' means profile was deleted; name='' or image='' means incomplete/broken profile
    const citizenStatement = `SELECT * FROM ${citizenTableName} WHERE view != '' AND name != '' AND image != ''`
    const citizenRows: any = await queryTable(chain, citizenStatement)

    if (!citizenRows || citizenRows.length === 0) {
      return []
    }

    onProgress?.('Converting citizen data', 2, 5)

    // Convert rows to NFTs and filter blocked citizens
    const citizens: NFT[] = []
    for (const row of citizenRows) {
      // Private profiles stay off the map: placing them would mean sending
      // their location to a geocoder.
      if (!BLOCKED_CITIZENS.has(row.id) && !row.offchain) {
        try {
          citizens.push(citizenRowToNFT(row as CitizenRow))
        } catch (error) {
          console.error(`Failed to convert citizen row ${row.id}:`, error)
        }
      }
    }

    if (citizens.length === 0) {
      return []
    }

    onProgress?.('Validating subscriptions', 3, 5)

    // Get citizen contract
    const citizenContract = getContract({
      client: serverClient,
      address: CITIZEN_ADDRESSES[chainSlug],
      abi: CitizenABI as any,
      chain,
    })

    // Batch validate subscriptions using Engine API
    const citizenIds = citizens.map((c: any) => c.metadata.id)

    onProgress?.('Processing location data', 4, 5)

    // Filter valid citizens and build location data
    const citizensLocationData: CitizenLocationData[] = []

    for (const citizen of citizens) {
      const citizenId = (citizen as any).metadata.id

      const citizenLocation = getAttribute(
        (citizen as any).metadata?.attributes as unknown as any[],
        'location'
      )?.value

      const parsed = parseLocationData(citizenLocation)

      let lat = parsed.lat
      let lng = parsed.lng
      let formattedAddress = parsed.name || 'Antarctica'

      // Legacy citizens stored their location as plain text with no
      // coordinates. Resolve the name so they show up in the right place
      // instead of being dumped at the South Pole — first via the static
      // legacy table, then the runtime geocoder for anything unknown.
      if ((lat === null || lng === null) && parsed.name) {
        const legacy = LEGACY_LOCATION_COORDS[parsed.name.trim().toLowerCase()]
        if (legacy) {
          lat = legacy.lat
          lng = legacy.lng
          formattedAddress = legacy.formattedAddress
        } else {
          const geo = await geocodeLocationText(parsed.name)
          if (geo) {
            lat = geo.lat
            lng = geo.lng
            formattedAddress = geo.name
          }
        }
      }

      // Still no usable coordinates — scatter across the Antarctic interior so
      // citizens with no real location are spread out and stay on the landmass
      if (lat === null || lng === null) {
        const scattered = scatterAntarctica(citizenId)
        lat = scattered.lat
        lng = scattered.lng
        formattedAddress = parsed.name || 'Antarctica'
      }

      citizensLocationData.push({
        id: citizenId,
        name: (citizen as any).metadata.name,
        location: citizenLocation || '',
        formattedAddress,
        image: (citizen as any).metadata.image,
        lat,
        lng,
      })
    }

    onProgress?.('Grouping by location', 5, 5)

    // Group citizens by location
    const groupedData = groupCitizensByLocation(citizensLocationData)

    return groupedData
  } catch (error) {
    console.error('Error fetching citizens with location:', error)
    return []
  }
}

/**
 * Get dummy data for development/testing
 */
export function getDummyCitizenLocationData(): GroupedLocationData[] {
  return [
    {
      citizens: [
        {
          id: '1',
          name: 'Ryan',
          location: '',
          formattedAddress: 'Antarctica',
          image:
            'https://b507f59d2508ebfb5e70996008095782.ipfscdn.io/ipfs/bafybeifh2vwvfxfy6fevqkirldplgp47sfblcfvhn7nsxo4z4krsuulf2e/',
          lat: -90,
          lng: 0,
        },
        {
          id: '2',
          name: 'name.get',
          location: 'Earth',
          formattedAddress: 'Antarctica',
          image:
            'https://b507f59d2508ebfb5e70996008095782.ipfscdn.io/ipfs/bafybeibo5na6nkatvor7bqisybzwtmh5n4l4wuws3uiyoqvjuuqwzwobna/',
          lat: -90,
          lng: 0,
        },
      ],
      names: ['Ryan', 'name.get'],
      formattedAddress: 'Antarctica',
      lat: -90,
      lng: 0,
      color: '#5e4dbf',
      size: 0.02,
    },
  ]
}
