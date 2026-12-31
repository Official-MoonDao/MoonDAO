import { CITIZEN_TABLE_NAMES, DEFAULT_CHAIN_V5 } from 'const/config'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'

/**
 * Whether this token was minted with the off-chain placeholder text. False too
 * while a new token is not in the table yet, so callers should try again later.
 */
export async function queryPlaceholderRow(tokenId: number): Promise<boolean> {
  const table = CITIZEN_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]
  const rows = await queryTable(
    DEFAULT_CHAIN_V5,
    `SELECT id, name, formId FROM ${table} WHERE id = ${Math.trunc(tokenId)} LIMIT 1`
  )
  return rows?.[0]?.offchain === true
}
