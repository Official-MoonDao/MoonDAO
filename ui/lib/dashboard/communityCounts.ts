// Community totals from the map's location groups. Zero means "not known", and
// the dashboard leaves the number out.
type LocationGroup = { citizens?: unknown[]; formattedAddress?: string }

export function countCitizens(groups: LocationGroup[]): number {
  return groups.reduce((sum, g) => sum + (g.citizens?.length ?? 0), 0)
}

/** Distinct countries, read from the last part of each formatted address. */
export function countCountries(groups: LocationGroup[]): number {
  const countries = groups
    .map((g) => g.formattedAddress?.split(',').pop()?.trim())
    .filter((c) => c && c !== 'Unknown')
  return new Set(countries).size
}
