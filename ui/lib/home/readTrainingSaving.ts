/** Server-side only (getStaticProps). */
import { DEFAULT_CHAIN_V5, MARKETPLACE_TABLE_NAMES } from 'const/config'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { orNull } from './orNull'
import { TRAINING_TEAM_ID, trainingSaving, VERIFIED_CLASS } from './trainingSaving'

export async function readTrainingSaving(): Promise<number | null> {
  if (process.env.NEXT_PUBLIC_CHAIN !== 'mainnet') return trainingSaving([VERIFIED_CLASS])
  const chain = DEFAULT_CHAIN_V5
  const table = MARKETPLACE_TABLE_NAMES[getChainSlug(chain)]
  const rows = await orNull(
    queryTable(
      chain,
      `SELECT title, price, currency, endTime FROM ${table} WHERE teamId = ${TRAINING_TEAM_ID}`
    ),
    'marketplace table'
  )
  return trainingSaving(Array.isArray(rows) ? rows : [VERIFIED_CLASS])
}
