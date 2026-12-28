// Server-only: the newest contributions to MoonDAO missions, from the subgraph.
import JBV5Controller from 'const/abis/JBV5Controller.json'
import {
  BENDYSTRAW_JB_VERSION,
  DEFAULT_CHAIN_V5,
  JBV5_CONTROLLER_ADDRESS,
  MISSION_TABLE_NAMES,
} from 'const/config'
import { BLOCKED_MISSIONS } from 'const/whitelist'
import { getContract, readContract } from 'thirdweb'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'

const SUBGRAPH_URL = `https://${
  process.env.NEXT_PUBLIC_CHAIN !== 'mainnet' ? 'testnet.' : ''
}bendystraw.xyz/${process.env.BENDYSTRAW_API_KEY}/graphql`

export type RecentDonation = {
  projectId: string
  missionId: string
  missionName: string
  missionImage?: string
  from: string
  amountWei: string
  timestamp: number
}

/** Newest first. The mission's name is left empty; see `getMissionInfo`. */
export async function getRecentDonations(): Promise<RecentDonation[]> {
  const chain = DEFAULT_CHAIN_V5
  const tableName = MISSION_TABLE_NAMES[getChainSlug(chain)]
  const missionRows: any[] = await queryTable(chain, `SELECT id, projectId FROM ${tableName}`)

  const projectIdToMission = new Map<number, any>()
  for (const row of missionRows) {
    if (row.projectId) projectIdToMission.set(Number(row.projectId), row)
  }
  if (projectIdToMission.size === 0) return []

  const query = `
    query {
      payEvents(
        where: {
          projectId_in: [${[...projectIdToMission.keys()].join(',')}]
          version: ${BENDYSTRAW_JB_VERSION}
          chainId: ${chain.id}
        }
        orderBy: "timestamp"
        orderDirection: "desc"
        limit: 20
      ) {
        items {
          projectId
          from
          beneficiary
          amount
          timestamp
        }
      }
    }
  `
  const response = await fetch(SUBGRAPH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Subgraph returned ${response.status}`)

  const { data } = await response.json()
  return (data?.payEvents?.items ?? []).map((ev: any) => ({
    projectId: String(ev.projectId),
    missionId: String(projectIdToMission.get(Number(ev.projectId))?.id ?? ''),
    missionName: '',
    // As on the mission page: who the contribution was made for.
    from: ev.beneficiary ?? ev.from ?? '',
    amountWei: String(ev.amount ?? '0'),
    timestamp: Number(ev.timestamp) * 1000,
  }))
}

export type MissionInfo = { name: string; image?: string }

/** Names and pictures by project id. A hidden or unreadable mission is left out. */
export async function getMissionInfo(
  donations: RecentDonation[]
): Promise<Record<string, MissionInfo>> {
  const controller = getContract({
    client: serverClient,
    address: JBV5_CONTROLLER_ADDRESS,
    abi: JBV5Controller.abi as any,
    chain: DEFAULT_CHAIN_V5,
  })
  const listed = donations.filter((d) => d.missionId && !BLOCKED_MISSIONS.has(Number(d.missionId)))
  const info: Record<string, MissionInfo> = {}
  await Promise.all(
    [...new Set(listed.map((d) => d.projectId))].map(async (projectId) => {
      try {
        const uri = await readContract({
          contract: controller,
          method: 'uriOf' as string,
          params: [projectId],
        })
        const response = await fetch(getIPFSGateway(String(uri)), {
          signal: AbortSignal.timeout(8000),
        })
        const metadata = await response.json()
        if (metadata?.name) info[projectId] = { name: metadata.name, image: metadata.logoUri }
      } catch (error) {
        console.warn(`Mission details failed for project ${projectId}:`, error)
      }
    })
  )
  return info
}
