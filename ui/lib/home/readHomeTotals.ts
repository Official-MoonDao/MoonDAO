/** Server-side only (getStaticProps). */
import { DEFAULT_CHAIN_V5, PROJECT_TABLE_NAMES } from 'const/config'
import { readCitizenCount } from '@/lib/join/socialProof'
import { PROJECT_ACTIVE, PROJECT_ENDED } from '@/lib/nance/types'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { countProjectRows, mergeTotals, VERIFIED_TOTALS, type HomeTotals } from './homeTotals'
import { orNull } from './orNull'

export async function readHomeTotals(): Promise<HomeTotals> {
  if (process.env.NEXT_PUBLIC_CHAIN !== 'mainnet') return VERIFIED_TOTALS
  const chain = DEFAULT_CHAIN_V5
  const table = PROJECT_TABLE_NAMES[getChainSlug(chain)]
  const [rows, citizens] = await Promise.all([
    orNull(queryTable(chain, `SELECT id, MDP, active FROM ${table}`), 'project table'),
    orNull(readCitizenCount(chain), 'citizen count'),
  ])
  const counted = Array.isArray(rows)
    ? countProjectRows(rows, {
        fundedStatuses: [PROJECT_ACTIVE, PROJECT_ENDED],
        isBlocked: isBlockedProject,
      })
    : {}
  return mergeTotals({ ...counted, citizens })
}
