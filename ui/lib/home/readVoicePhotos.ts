/** Server-side only (getStaticProps). */
import { CITIZEN_VOICES } from 'const/citizenHomeContent'
import { CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { orNull } from './orNull'

/** Profile photo by Citizen id. */
export type VoicePhotos = Record<number, string>

/**
 * Someone we quote keeps their photo after their year ends, so this does not
 * check expiry the way the /join directory does.
 */
export async function readVoicePhotos(): Promise<VoicePhotos> {
  if (process.env.NEXT_PUBLIC_CHAIN !== 'mainnet') return {}
  const ids = Object.values(CITIZEN_VOICES).map((voice) => voice.citizenId)
  const table = CITIZEN_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]
  const rows = await orNull(
    queryTable(DEFAULT_CHAIN_V5, `SELECT id, image FROM ${table} WHERE id IN (${ids.join(', ')})`),
    'voice photos'
  )
  if (!Array.isArray(rows)) return {}
  return Object.fromEntries(rows.filter((row) => row.image).map((row) => [row.id, row.image]))
}
