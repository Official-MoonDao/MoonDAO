const COUNTRY_SHORT: Record<string, string> = { USA: 'USA', 'United States': 'USA', UK: 'UK' }

/**
 * A place name short enough for a directory card: "Ocala, FL" or
 * "Goiânia, Brazil". Street lines and postal codes are left out.
 */
export function shortPlace(place: string): string {
  let parts = place
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length >= 4 && /\d/.test(parts[0])) parts = parts.slice(1)
  parts = parts
    .map((part) =>
      part
        .split(/\s+/)
        .filter((word) => !/\d/.test(word))
        .join(' ')
    )
    .filter(Boolean)
  if (parts.length <= 2) return parts.join(', ')
  const country = parts[parts.length - 1]
  if (COUNTRY_SHORT[country] === 'USA') return parts.slice(-3, -1).join(', ')
  return `${parts[0]}, ${country}`
}
