import { CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import { getChainSlug } from '@/lib/thirdweb/chain'

/** True for a plain read of the citizen table, whose `id` is a citizen's token id. */
export function isCitizenTableQuery(
  statement: string,
  table: string | undefined = CITIZEN_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]
): boolean {
  if (!table || /\b(join|union|with)\b/i.test(statement)) return false
  const sources = [...statement.matchAll(/\bfrom\s+([A-Za-z0-9_]+)/gi)].map((m) => m[1])
  return sources.length === 1 && sources[0].toLowerCase() === table.toLowerCase()
}
