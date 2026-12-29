import { FEATURED_TEAMS, BLOCKED_TEAMS, BLOCKED_CITIZENS } from 'const/whitelist'
import { NetworkNFT } from './types'

export function sortTeamsWithFeatured(teams: NetworkNFT[]): NetworkNFT[] {
  return [...teams].sort((a: NetworkNFT, b: NetworkNFT) => {
    const aId = Number(a.metadata.id)
    const bId = Number(b.metadata.id)
    const aIsFeatured = FEATURED_TEAMS.includes(aId)
    const bIsFeatured = FEATURED_TEAMS.includes(bId)

    if (aIsFeatured && bIsFeatured) {
      return (
        FEATURED_TEAMS.indexOf(aId) - FEATURED_TEAMS.indexOf(bId)
      )
    } else if (aIsFeatured) {
      return -1
    } else if (bIsFeatured) {
      return 1
    } else {
      return 0
    }
  })
}

export function filterBlockedTeams(teams: NetworkNFT[]): NetworkNFT[] {
  return teams.filter((team) => {
    const teamId = Number(team.metadata.id)
    return !BLOCKED_TEAMS.has(teamId)
  })
}

export function filterBlockedCitizens(citizens: NetworkNFT[]): NetworkNFT[] {
  return citizens.filter((citizen) => {
    const citizenId = Number(citizen.metadata.id)
    return !BLOCKED_CITIZENS.has(citizenId)
  })
}

export function buildSearchClause(search: string, column: string = 'name'): string {
  if (!search || search.trim() === '') {
    return ''
  }
  const sanitized = search.trim().replace(/'/g, "''")
  return `WHERE ${column} LIKE '%${sanitized}%'`
}

export function buildSearchClauseForCount(search: string, column: string = 'name'): string {
  return buildSearchClause(search, column)
}

/**
 * Builds a WHERE clause that searches across citizen name, bio (description),
 * and location so that queries like "engineer", "Brazil", or "satellite" return
 * relevant results from the full citizen profile, not just the name field.
 */
export function buildCitizenSearchClause(
  search: string,
  /** Citizens whose matching profile is stored off-chain, so SQL cannot find them. */
  alsoIds: number[] = []
): string {
  if (!search || search.trim() === '') {
    return ''
  }
  const sanitized = search.trim().replace(/'/g, "''")
  const term = `'%${sanitized}%'`
  const ids = alsoIds.filter((id) => Number.isSafeInteger(id))
  const byId = ids.length > 0 ? ` OR id IN (${ids.join(',')})` : ''
  return `WHERE (LOWER(name) LIKE LOWER(${term}) OR LOWER(description) LIKE LOWER(${term}) OR LOWER(location) LIKE LOWER(${term})${byId})`
}

export function buildPaginationClause(page: number, pageSize: number): string {
  const offset = (page - 1) * pageSize
  return `LIMIT ${pageSize} OFFSET ${offset}`
}

export function calculateMaxPage(totalCount: number, pageSize: number): number {
  return Math.max(1, Math.ceil(totalCount / pageSize))
}

export function buildExcludeIdsCondition(ids: Set<number>): string {
  if (!ids || ids.size === 0) return ''
  const safeIds = Array.from(ids)
    .map((id) => Math.trunc(Number(id)))
    .filter((id) => Number.isFinite(id))
  if (safeIds.length === 0) return ''
  return `id NOT IN (${safeIds.join(',')})`
}

export function appendToWhereClause(whereClause: string, condition: string): string {
  if (!condition) return whereClause
  if (!whereClause) return `WHERE ${condition}`
  return `${whereClause} AND ${condition}`
}

