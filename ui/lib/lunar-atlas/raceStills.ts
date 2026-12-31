// A picture of each race's machines, for the phones and low-power computers that see the base
// as a still until they ask for 3D. Taken from the scene by scripts/moonbase-race-stills.mjs.
import { SEED_ATLAS } from './index'

const WITH_STILL = new Set(
  SEED_ATLAS.sharedGoals.filter((goal) => goal.projectIds.length > 1).map((goal) => goal.id)
)

export function raceStill(goalId: string | null | undefined): string | undefined {
  return goalId && WITH_STILL.has(goalId)
    ? `/moonbase-races/${goalId.replace('shared-', '')}.webp`
    : undefined
}
