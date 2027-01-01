// How much ground each machine takes. Kept apart from the models so that the layout, and
// the tests of it, can ask without loading any of them.
import { CREWED_PAD_R_M, crewedPadOf } from './baseplan'
import { LANDING_PATCH_R_M } from './groundworks'
import { BREACH_LOT_RADIUS_M, MASS_DRIVER_ID } from './trackplan'
import type { Project } from './types'

/** Farthest point of each machine from its own middle at ground level, in metres. */
export const MACHINE_FOOTPRINT_M: Record<string, number> = {
  // Small rovers
  'blue-origin-viper': 0.9,
  'astrolab-flip': 1.3,
  'astrolab-night': 1.3,
  'lunar-outpost-mapp': 0.29,
  'voyager-cuberover': 0.26,
  'ispace-tenacious': 0.31,
  'cmu-iris': 0.23,
  'isro-jaxa-lupex': 1.34,
  // Crewed rovers
  'astrolab-flex': 2.31,
  'lunar-outpost-lunar-dawn': 2.47,
  'lunar-outpost-night': 2.47,
  'im-moon-racer': 2.44,
  'jaxa-lunar-cruiser': 3.41,
  'nasa-moonfall': 1,
  // Habitats
  'nasa-artemis-base-camp': 17.2,
  ilrs: 11.9,
  'thales-mph': 5.5,
  'sierra-space-life': 4.6,
  // Oxygen and metals
  'blue-origin-blue-alchemist': 10.2,
  'sierra-space-carbothermal': 4.1,
  'lunar-resources-mre': 2.1,
  'cislune-lunar-isru': 4,
  // Pad builders
  'icon-project-olympus': 7.5,
  'redwire-mason': 7.3,
  'astroport-lunatron': 7.2,
  'ai-spacefactory-react': 8,
  'astrobotic-additive-construction': 7.6,
  // Reactors, with the soil banked round them
  'lockheed-fission-surface-power': 10.4,
  'westinghouse-fission-surface-power': 10.2,
  'ix-fission-surface-power': 9.7,
  // Night power
  'zeno-harmonia': 0.55,
  'zeno-survive-the-night': 0.48,
  'astrobotic-nite': 0.6,
  'venturi-lunar-battery': 0.42,
  'perpetual-atomics-endure': 0.09,
  'cnnc-lunar-rtg': 0.13,
  'rosatom-lunar-rtg': 0.11,
  'isro-barc-rhu': 0.07,
  'nasa-minicast': 3.25,
  // Comms
  'nokia-lunar-lte': 0.75,
  'im-near-space-network': 1.06,
  'esa-lunar-pathfinder': 0.86,
  'crescent-parsec': 0.5,
  'solstar-lunar-wifi': 2.5,
  // Landers, legs out
  'blue-origin-blue-moon-mk1': 2.95,
  'astrobotic-griffin': 2.25,
  'im-nova-c': 2.32,
  'im-4-volatiles': 2.32,
  'firefly-blue-ghost': 1.74,
  'firefly-night': 1.74,
  'cnsa-change-7': 2.4,
  'ispace-apex': 1.65,
  'ispace-night': 1.65,
  'spacex-starship-hls': 9.27,
  'blue-origin-blue-moon-mk2': 6.48,
}

/**
 * Radius of the plot a machine is given, in metres, or undefined for one nobody has
 * modelled. For a lander it is what it was given to land on, whatever its own legs span: a
 * paved pad for the crewed ones, a cleared patch for the small. The mass driver's lot holds
 * its breach works only; its track is checked as a corridor (see trackplan).
 */
export function plotGroundM(project: Pick<Project, 'id' | 'type'>): number | undefined {
  if (crewedPadOf(project.id)) return CREWED_PAD_R_M
  if (project.type === 'lander') return LANDING_PATCH_R_M
  if (project.id === MASS_DRIVER_ID) return BREACH_LOT_RADIUS_M
  return MACHINE_FOOTPRINT_M[project.id]
}
