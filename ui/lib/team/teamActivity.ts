//server-side only
import { JOBS_TABLE_NAMES } from 'const/config'
import { isJobOpen } from '@/lib/jobs/jobMetadata'
import { filterJobsByActiveTeam } from '@/lib/jobs/jobsTable'
import { openRoles, RoleSummary } from '@/lib/jobs/roleSummary'
import { getListingAvailability } from '@/lib/marketplace/listing'
import {
  filterListingsByActiveTeam,
  getMarketplaceTableName,
} from '@/lib/marketplace/marketplaceTable'
import { Chain } from '@/lib/rpc/chains'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import type { Job } from '@/components/jobs/Job'
import type { TeamListing } from '@/components/subscription/TeamListing'

export type TeamActivity = {
  /** Open roles, or null when they couldn't be read. */
  roles: RoleSummary[] | null
  /** Items for sale now, or null when they couldn't be read. */
  listings: TeamListing[] | null
  /** Every post the team ever made, so an old shared link can still be matched. */
  jobIds: number[]
  listingIds: number[]
}

async function readRows<T>(chain: Chain, tableName: string, teamId: number): Promise<T[]> {
  const statement = `SELECT * FROM ${tableName} WHERE teamId = ${teamId} ORDER BY id DESC`
  return (await queryTable(chain, statement)) || []
}

/** What a team is offering right now, for the first paint of its profile. */
export async function fetchTeamActivity(chain: Chain, teamId: number): Promise<TeamActivity> {
  const now = Math.floor(Date.now() / 1000)
  const [jobs, listings] = await Promise.allSettled([
    readRows<Job>(chain, JOBS_TABLE_NAMES[getChainSlug(chain)], teamId).then(async (rows) => ({
      ids: rows.map((row) => Number(row.id)),
      open: await filterJobsByActiveTeam(
        chain,
        rows.filter((row) => isJobOpen(row, now)),
        now
      ),
    })),
    getMarketplaceTableName(chain)
      .then((tableName) => readRows<TeamListing>(chain, tableName, teamId))
      .then(async (rows) => ({
        ids: rows.map((row) => Number(row.id)),
        open: await filterListingsByActiveTeam(
          chain,
          rows.filter((row) => getListingAvailability(row, now).status === 'live'),
          now
        ),
      })),
  ])

  for (const result of [jobs, listings]) {
    if (result.status === 'rejected') {
      console.error(`Failed to read what team ${teamId} is offering:`, result.reason)
    }
  }

  return {
    roles: jobs.status === 'fulfilled' ? openRoles(jobs.value.open, now) : null,
    listings: listings.status === 'fulfilled' ? listings.value.open : null,
    jobIds: jobs.status === 'fulfilled' ? jobs.value.ids : [],
    listingIds: listings.status === 'fulfilled' ? listings.value.ids : [],
  }
}
