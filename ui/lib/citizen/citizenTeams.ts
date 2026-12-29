import { MOONDAO_HAT_TREE_IDS, TEAM_TABLE_NAMES } from 'const/config'
import { BLOCKED_TEAMS } from 'const/whitelist'
import { processHatsWithTeamData } from '@/lib/hats/batchHatOperations'
import hatsSubgraphClient from '@/lib/hats/hatsSubgraphClient'
import type { Chain } from '@/lib/rpc/chains'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'

export type CitizenTeam = { id: number; name: string; image: string }

/** Teams this wallet holds a role in. Empty when the lookup fails. */
export async function fetchCitizenTeams(chain: Chain, wallet: string): Promise<CitizenTeam[]> {
  const chainSlug = getChainSlug(chain)
  try {
    const wearer = await hatsSubgraphClient.getWearer({
      chainId: chain.id,
      wearerAddress: wallet as `0x${string}`,
      props: {
        currentHats: { props: { tree: {}, admin: { admin: { admin: {} } } } },
      },
    })
    const hats = (wearer.currentHats ?? []).filter(
      (hat: any) => hat.tree.id === MOONDAO_HAT_TREE_IDS[chainSlug]
    )
    const withTeams: any[] = await processHatsWithTeamData(chain, hats)
    const ids = [...new Set(withTeams.map(({ teamId }) => Number(teamId)))].filter(
      (id) => Number.isSafeInteger(id) && id > 0 && !BLOCKED_TEAMS.has(id)
    )
    if (ids.length === 0) return []

    const rows = await queryTable(
      chain,
      `SELECT id, name, image FROM ${TEAM_TABLE_NAMES[chainSlug]} WHERE id IN (${ids.join(
        ','
      )}) ORDER BY name`
    )
    return ((rows ?? []) as any[])
      .filter(({ name }) => Boolean(name))
      .map(({ id, name, image }) => ({ id, name, image: image ?? '' }))
  } catch (error) {
    console.error('Failed to load teams for citizen:', error)
    return []
  }
}
