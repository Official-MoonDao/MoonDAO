import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'

// Parse citizen location from Tableland (can be JSON or plain string)
export function getCitizenLocation(citizen: any): string | null {
  const loc =
    citizen?.location ??
    citizen?.metadata?.attributes?.find((a: any) => a.trait_type === 'location')?.value
  if (!loc || typeof loc !== 'string') return null
  const trimmed = loc.trim()
  if (!trimmed || trimmed.startsWith('[object')) return null
  try {
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed)
      return parsed?.name || null
    }
    return trimmed
  } catch {
    return trimmed
  }
}

// Mirrors the on-chain HAS_COMPLETED_CITIZEN_PROFILE verifier (see
// ui/lib/xp/config.ts + has-completed-citizen-profile-proof.ts): a profile is
// considered complete with a description (bio) + at least one of
// location / discord / twitter / website.
export function isCitizenProfileComplete(citizen: any): boolean {
  const getAttr = (trait: string) =>
    citizen?.[trait] ??
    citizen?.metadata?.attributes?.find((a: any) => a.trait_type === trait)?.value
  const hasValue = (val: any) => (typeof val === 'string' ? val.trim().length > 0 : !!val)

  return (
    hasValue(citizen?.metadata?.description ?? citizen?.description) &&
    (!!getCitizenLocation(citizen) ||
      ['discord', 'twitter', 'website'].some((trait) => hasValue(getAttr(trait))))
  )
}

/** Profile page for a citizen, or null while its name or id is unknown. */
export function citizenProfileHref(citizen: any): string | null {
  const name = citizen?.metadata?.name
  const id = citizen?.metadata?.id ?? citizen?.id
  if (!name || id === undefined || id === null || id === '') return null
  return `/citizen/${generatePrettyLinkWithId(name, id)}`
}
