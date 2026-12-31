import { isCompetitorClaimed, type DePrizeRaceBinding } from '@/lib/deprize/competitions'
import { FIELD_COLOR, OUTCOME_COLORS } from '@/lib/deprize/constants'
import { orgById, projectById, SEED_ATLAS } from '@/lib/lunar-atlas'
import { orgColor } from '@/lib/lunar-atlas/display'

/**
 * One color per outcome, by on-chain position, so a competitor looks the same
 * on the list of prizes, on its prize page and in the charts. Claimed listings
 * get their brand color; the open field is always gray.
 */
export function outcomeColors(count: number, binding?: DePrizeRaceBinding): string[] {
  return Array.from({ length: count }, (_, i) => {
    const outcome = binding?.outcomes[i]
    if (outcome?.field) return FIELD_COLOR
    const fallback = OUTCOME_COLORS[i % OUTCOME_COLORS.length]
    if (!outcome || !isCompetitorClaimed(outcome)) return fallback
    const project = outcome.projectId ? projectById(SEED_ATLAS, outcome.projectId) : undefined
    const org = project ? orgById(SEED_ATLAS, project.orgId) : undefined
    return orgColor(org) || fallback
  })
}
