// What a race calls one of its teams.
//
// A prize names the flight that is racing ("Griffin Mission One"), while the atlas names the
// family it belongs to ("Peregrine & Griffin Landers"). The homepage and the prize pages show
// the flight, so the base does too: in the list, on the button and over the machine.
import { findDePrizeIdForGoal, getDePrizeRaceBinding } from '@/lib/deprize/competitions'
import type { Organization, Project } from './types'

// The names are the same on every chain. Arbitrum is where the prizes are.
const CHAIN = 'arbitrum'

export function teamName(raceId: string | undefined, project: Project): string {
  const id = raceId ? findDePrizeIdForGoal(CHAIN, raceId) : undefined
  const outcome = getDePrizeRaceBinding(CHAIN, id)?.outcomes.find(
    (o) => !o.field && o.projectId === project.id
  )
  return outcome?.vehicleLabel ?? project.name
}

/** Who builds it, or what it is when the name is already the builder's. */
export function teamMaker(name: string, project: Project, organization?: Organization): string {
  if (project.orgId === 'unassigned') return 'No developer yet'
  const org = organization?.name ?? project.orgId
  return org.toLowerCase() === name.toLowerCase() ? project.name : org
}
