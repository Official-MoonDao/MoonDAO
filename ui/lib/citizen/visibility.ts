import { getAttribute } from '../utils/nft'

/**
 * Citizens to show in lists: the directory, the map and new-member feeds.
 * A deleted profile has an empty `view`. A citizen who opted out in their
 * settings has `private`, and can still be opened from a direct link.
 */
export const LISTED_CITIZENS_SQL = "view NOT IN ('', 'private')"

export function isListed(nft: any): boolean {
  const view = getAttribute(nft?.metadata?.attributes, 'view')?.value
  return Boolean(view) && view !== 'private'
}
