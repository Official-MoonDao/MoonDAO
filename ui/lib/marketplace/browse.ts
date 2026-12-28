import { ownerFallbackName } from '@/lib/project/projectOwnerId'
import type { TeamListing } from '@/components/subscription/TeamListing'
import { listingMatchesSearch } from './listing'

export const ALL_SELLERS = 'all'

type Sold = Pick<TeamListing, 'teamId' | 'teamName'>

export function sellerName(listing: Sold): string {
  return listing.teamName || ownerFallbackName(listing.teamId)
}

/** Everyone with something for sale, by name, with how many items they have. */
export function sellerOptions(listings: Sold[]): { value: string; label: string }[] {
  const sellers = new Map<string, { name: string; count: number }>()
  for (const listing of listings) {
    const id = String(listing.teamId)
    const seller = sellers.get(id) ?? { name: sellerName(listing), count: 0 }
    seller.count += 1
    sellers.set(id, seller)
  }
  return [
    { value: ALL_SELLERS, label: `All sellers (${listings.length})` },
    ...Array.from(sellers, ([value, { name, count }]) => ({ value, name, count }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ value, name, count }) => ({ value, label: `${name} (${count})` })),
  ]
}

/** Matches the search against an item's title, description, tag and seller. */
export function filterListings<
  T extends Sold & Pick<TeamListing, 'title'> & Partial<Pick<TeamListing, 'description' | 'tag'>>
>(listings: T[], { search, seller }: { search: string; seller: string }): T[] {
  const query = search.trim().toLowerCase()
  return listings.filter(
    (listing) =>
      (seller === ALL_SELLERS || String(listing.teamId) === seller) &&
      listingMatchesSearch({ ...listing, teamName: sellerName(listing) }, query)
  )
}
