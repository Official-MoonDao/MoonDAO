import { CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'

/** Server only. The public profile of the citizen behind an invite link, lapsed or not. */
export type Inviter = {
  id: string
  name: string
  image: string
  wallet: string
}

const WALLET_PATTERN = /^0x[a-fA-F0-9]{40}$/

/** Null when there is no such citizen. Throws when the lookup itself fails. */
export async function readInviter(
  by: { id: number } | { wallet: string }
): Promise<Inviter | null> {
  let where: string
  if ('id' in by) {
    if (!Number.isSafeInteger(by.id) || by.id < 0) return null
    where = `id = ${by.id}`
  } else {
    if (!WALLET_PATTERN.test(by.wallet)) return null
    where = `owner = '${by.wallet.toLowerCase()}'`
  }
  const table = CITIZEN_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]
  const rows = (await queryTable(
    DEFAULT_CHAIN_V5,
    `SELECT id, name, image, owner FROM ${table} WHERE ${where} LIMIT 1`
  )) as any[]
  const row = rows?.[0]
  if (!row || !WALLET_PATTERN.test(String(row.owner)) || BLOCKED_CITIZENS.has(Number(row.id))) {
    return null
  }
  return {
    id: String(row.id),
    name:
      String(row.name ?? '')
        .trim()
        .slice(0, 60) || 'A MoonDAO Citizen',
    image: String(row.image ?? ''),
    wallet: String(row.owner).toLowerCase(),
  }
}

export type CitizenProfile = { name: string; image: string }

/** Public names and pictures by token id. Missing ones are left out. */
export async function readCitizenProfiles(
  ids: readonly string[]
): Promise<Map<string, CitizenProfile>> {
  const safe = Array.from(new Set(ids.filter((id) => /^\d{1,9}$/.test(id))))
  if (!safe.length) return new Map()
  const table = CITIZEN_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]
  const rows = (await queryTable(
    DEFAULT_CHAIN_V5,
    `SELECT id, name, image FROM ${table} WHERE id IN (${safe.join(',')})`
  )) as any[]
  return new Map(
    (rows ?? []).map((row) => [
      String(row.id),
      { name: String(row.name ?? '').trim(), image: String(row.image ?? '') },
    ])
  )
}
