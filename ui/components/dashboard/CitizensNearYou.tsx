import { MapPinIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useMemo } from 'react'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import type { GroupedLocationData } from '@/lib/network/types'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'

const SHOWN = 5
/** What counts as "near" for the headline count. */
const NEAR_KM = 500
const KM_PER_MILE = 1.609344

type Neighbor = {
  id: string | number
  name: string
  image?: string
  place: string
  km: number
}

function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(bLat - aLat)
  const dLng = rad(bLng - aLng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

/** Miles for the few locales that use them, kilometers for everyone else. */
function usesMiles(): boolean {
  if (typeof navigator === 'undefined') return false
  return /-(US|GB|LR|MM)$/i.test(navigator.language || '')
}

function formatDistance(km: number, miles: boolean): string {
  const value = miles ? km / KM_PER_MILE : km
  const rounded = value < 10 ? Math.max(1, Math.round(value)) : Math.round(value / 5) * 5
  return `${rounded.toLocaleString()} ${miles ? 'mi' : 'km'}`
}

/**
 * The Citizens closest to this one, from the same public locations the
 * network map shows. A Citizen with no location on their profile gets a
 * prompt to add one instead.
 */
export default function CitizensNearYou({
  locations,
  citizenId,
  profileEditHref,
}: {
  /** Citizens grouped by place, as the globe receives them. */
  locations: GroupedLocationData[]
  citizenId?: number | string
  profileEditHref: string
}) {
  const result = useMemo(() => {
    if (citizenId == null || !locations?.length) return null
    const mine = String(citizenId)
    const home = locations.find((group) => group.citizens?.some((c) => String(c.id) === mine))
    if (!home) return null
    const neighbors: Neighbor[] = []
    for (const group of locations) {
      const km = group === home ? 0 : distanceKm(home.lat, home.lng, group.lat, group.lng)
      for (const c of group.citizens ?? []) {
        if (String(c.id) === mine) continue
        neighbors.push({
          id: c.id,
          name: c.name,
          image: c.image,
          place: c.formattedAddress || group.formattedAddress,
          km,
        })
      }
    }
    neighbors.sort((a, b) => a.km - b.km)
    return {
      home: home.formattedAddress,
      nearCount: neighbors.filter((n) => n.km <= NEAR_KM).length,
      neighbors: neighbors.slice(0, SHOWN),
    }
  }, [locations, citizenId])

  // Without location data there is nothing to say about anyone.
  if (!locations?.length || citizenId == null) return null

  const miles = usesMiles()
  const radius = formatDistance(NEAR_KM, miles)

  return (
    <section
      aria-labelledby="citizens-near-you-heading"
      className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5"
    >
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3
          id="citizens-near-you-heading"
          className="text-white text-base font-bold flex items-center gap-2"
        >
          <MapPinIcon className="w-5 h-5 text-teal-400" />
          Citizens near you
        </h3>
        <Link
          href="/map"
          className="text-xs font-medium text-white/50 hover:text-white transition-colors whitespace-nowrap"
        >
          Map →
        </Link>
      </div>

      {!result ? (
        <div className="mt-2">
          <p className="text-white/55 text-sm leading-snug">
            Add a location to your profile to see which Citizens live near you, and to show up on
            the map for them.
          </p>
          <Link
            href={profileEditHref}
            className="inline-block mt-3 px-3 py-1.5 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/25 text-teal-100 text-xs font-semibold transition-colors"
          >
            Add your location
          </Link>
        </div>
      ) : result.neighbors.length === 0 ? (
        <p className="text-white/55 text-sm mt-2">No other Citizens have shared a location yet.</p>
      ) : (
        <>
          <p className="text-white/45 text-xs mb-3">
            {result.nearCount > 0
              ? `${result.nearCount} within ${radius} of ${result.home}`
              : `No one within ${radius} of ${result.home} yet. These are the closest.`}
          </p>
          <ul className="space-y-1">
            {result.neighbors.map((n) => (
              <li key={n.id}>
                <Link
                  href={`/citizen/${generatePrettyLinkWithId(n.name, n.id)}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-1.5 -mx-2 hover:bg-white/5 transition-colors"
                >
                  <span className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0 bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white text-xs font-bold">
                    {n.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getIPFSGateway(n.image)}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      n.name?.[0]?.toUpperCase()
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-white text-sm font-medium truncate">{n.name}</span>
                    <span className="block text-white/40 text-[11px] truncate">{n.place}</span>
                  </span>
                  <span className="text-white/50 text-xs flex-shrink-0 tabular-nums">
                    {n.km < 1 ? 'Same place' : formatDistance(n.km, miles)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
