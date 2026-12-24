import CitizenABI from 'const/abis/Citizen.json'
import CitizenTableABI from 'const/abis/CitizenTable.json'
import TeamABI from 'const/abis/Team.json'
import TeamTableABI from 'const/abis/TeamTable.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_ADDRESSES,
  DEFAULT_CHAIN_V5,
  TEAM_ADDRESSES,
  TEAM_TABLE_ADDRESSES,
} from 'const/config'
import { getContract, readContract } from 'thirdweb'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { isResponseId } from '@/lib/typeform/requestIds'

const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)

const teamContract = getContract({
  address: TEAM_ADDRESSES[chainSlug],
  abi: TeamABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

const teamTableContract = getContract({
  address: TEAM_TABLE_ADDRESSES[chainSlug],
  abi: TeamTableABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

const citizenContract = getContract({
  address: CITIZEN_ADDRESSES[chainSlug],
  abi: CitizenABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

const citizenTableContract = getContract({
  address: CITIZEN_TABLE_ADDRESSES[chainSlug],
  abi: CitizenTableABI as any,
  client: serverClient,
  chain: DEFAULT_CHAIN_V5,
})

// Tableland table names are immutable once the table is created, so cache them
// after the first successful read. This removes two thirdweb contract reads per
// request (a meaningful win when the RPC is being rate-limited) and avoids a
// throw site that would otherwise bubble up as a spurious 403.
let cachedTeamTableName: string | null = null
let cachedCitizenTableName: string | null = null

async function getCachedTableNames(): Promise<{
  teamTableName: string
  citizenTableName: string
}> {
  if (!cachedTeamTableName) {
    cachedTeamTableName = (await readContract({
      contract: teamTableContract,
      method: 'getTableName' as string,
      params: [],
    })) as string
  }
  if (!cachedCitizenTableName) {
    cachedCitizenTableName = (await readContract({
      contract: citizenTableContract,
      method: 'getTableName' as string,
      params: [],
    })) as string
  }
  return {
    teamTableName: cachedTeamTableName,
    citizenTableName: cachedCitizenTableName,
  }
}

// Helper function to get form IDs based on type
async function getFormIdsByType(type: 'team' | 'citizen'): Promise<string[]> {
  if (type === 'team') {
    return [
      process.env.NEXT_PUBLIC_TYPEFORM_TEAM_FORM_ID as string,
      process.env.NEXT_PUBLIC_TYPEFORM_TEAM_EMAIL_FORM_ID as string,
    ].filter(Boolean)
  } else {
    return [
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID as string,
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_SHORT_FORM_ID as string,
      process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_EMAIL_FORM_ID as string,
    ].filter(Boolean)
  }
}

// Helper function to fetch response from multiple form IDs
export async function fetchResponseFromFormIds(
  formIds: string[],
  responseId: string
): Promise<any> {
  for (const formId of formIds) {
    try {
      const result = await fetch(
        `https://api.typeform.com/forms/${formId}/responses?included_response_ids=${responseId}`,
        {
          headers: {
            Authorization: `Bearer ${process.env.TYPEFORM_PERSONAL_ACCESS_TOKEN}`,
          },
        }
      )

      if (result.ok) {
        const data = await result.json()
        if (data.total_items > 0) {
          return data
        }
      }
    } catch (error) {
      console.log(`Error fetching from form ${formId}:`, error)
      continue
    }
  }
  return null
}

export async function hasAccessToResponse(
  walletAddresses: string[],
  responseId: string
): Promise<{
  hasAccess: boolean
  error?: string
  type?: 'team' | 'citizen'
  formIds?: string[]
  /** True when a citizen or team table row already exists for this form id. */
  indexed?: boolean
}> {
  try {
    if (walletAddresses.length === 0) {
      return { hasAccess: false, error: 'No wallet addresses found' }
    }

    if (!isResponseId(responseId)) {
      return { hasAccess: false, error: 'Invalid response id' }
    }

    // Get table names (cached — these never change for a deployment)
    const { teamTableName, citizenTableName } = await getCachedTableNames()

    // A failed lookup falls to the outer catch. It is not the same as no row.
    const [team, citizen]: any[][] = await Promise.all(
      [teamTableName, citizenTableName].map((table) =>
        queryTable(DEFAULT_CHAIN_V5, `SELECT * FROM ${table} WHERE formId = '${responseId}'`)
      )
    )

    const someWallet = async (check: (wallet: string) => Promise<boolean>) => {
      for (const wallet of walletAddresses) {
        try {
          if (await check(wallet)) return true
        } catch {
          // This wallet has no token, or could not be checked. Try the next.
        }
      }
      return false
    }

    // Every row that names this response has to be the caller's.
    for (const { id } of team) {
      const isManager = await someWallet(
        async (wallet) =>
          (await readContract({
            contract: teamContract,
            method: 'isManager' as string,
            params: [id, wallet],
          })) as unknown as boolean
      )
      if (!isManager) {
        return { hasAccess: false, error: 'User is not a manager of the team', indexed: true }
      }
    }
    for (const { id } of citizen) {
      const isOwner = await someWallet(async (wallet) => {
        const owned = await readContract({
          contract: citizenContract,
          method: 'getOwnedToken' as string,
          params: [wallet],
        })
        return Number(owned) === Number(id)
      })
      if (!isOwner) {
        return { hasAccess: false, error: 'User does not own the citizen nft', indexed: true }
      }
    }

    const indexed = team.length > 0 || citizen.length > 0
    const type = team.length > 0 ? 'team' : 'citizen'
    const formIds = await getFormIdsByType(type)
    // No matching row still returns hasAccess for legacy Typeform polling.
    // Native contact routes must not treat that as authorization; they use `indexed`.
    return { hasAccess: true, type, formIds, indexed }
  } catch (error) {
    console.error('Error checking access to response:', error)
    return { hasAccess: false, error: 'Internal server error' }
  }
}
