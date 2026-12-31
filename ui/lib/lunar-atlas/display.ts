// Presentation helpers for the atlas: human labels + colors for project types,
// milestone statuses, timeline states, and organization fallbacks. Pure (no
// React) so both the 3D layer and the HTML panels share one source of truth.

import type {
  MilestoneStatus,
  Organization,
  ProjectType,
  RosterStatus,
} from './types'
import type { ProjectTimeStatus } from './selectors'

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  habitat: 'Habitat',
  lander: 'Lander',
  rover: 'Rover',
  isru_plant: 'ISRU plant',
  power: 'Power',
  comms_pnt: 'Comms / PNT',
  orbital: 'Orbital',
  construction: 'Surface construction',
  mass_driver: 'Mass driver',
  prospecting: 'Prospecting',
  other: 'Other',
}

// A compact emoji glyph per type — cheap, legible iconography for markers and
// legends without shipping an icon set.
export const PROJECT_TYPE_GLYPH: Record<ProjectType, string> = {
  habitat: '🛖',
  lander: '🛬',
  rover: '🚙',
  isru_plant: '⚗️',
  power: '⚡',
  comms_pnt: '📡',
  orbital: '🛰',
  construction: '🧱',
  mass_driver: '🧲',
  prospecting: '🧊',
  other: '◆',
}

// Accent color per tech-tree category. Sites on the globe are category-level
// (one generic asset per tech tree), so they color by capability, not by
// organization — org brand colors take over once a specific competitor is
// selected.
export const PROJECT_TYPE_COLOR: Record<ProjectType, string> = {
  habitat: '#86efac', // green
  lander: '#67e8f9', // cyan
  rover: '#fcd34d', // amber
  isru_plant: '#c4b5fd', // violet
  power: '#fde047', // yellow
  comms_pnt: '#93c5fd', // blue
  orbital: '#a5b4fc', // indigo
  construction: '#f0abfc', // fuchsia — matches the race zone rings
  mass_driver: '#5eead4', // teal — freed up by the crewed_base/habitat merge
  prospecting: '#7dd3fc', // sky — water ice, distinct from the lander cyan
  other: '#d1d5db', // gray
}

// How a roster status reads to a visitor. "Listed" was curator jargon and
// looked like a confirmed entry; official / unofficial is the actual split.
export type ParticipationKind = 'official' | 'unofficial' | 'declined'

export function participationKind(
  status?: RosterStatus
): ParticipationKind | undefined {
  if (!status) return undefined
  if (status === 'consented') return 'official'
  if (status === 'declined') return 'declined'
  return 'unofficial'
}

export const PARTICIPATION_LABEL: Record<ParticipationKind, string> = {
  official: 'Official participant',
  unofficial: 'Unofficial — listed by MoonDAO, not confirmed',
  declined: 'Declined to participate',
}

export const ROSTER_STATUS_LABEL: Record<RosterStatus, string> = {
  listed: PARTICIPATION_LABEL.unofficial,
  invited: 'Unofficial — invited, awaiting a response',
  consented: PARTICIPATION_LABEL.official,
  declined: PARTICIPATION_LABEL.declined,
}

export const MILESTONE_STATUS_LABEL: Record<MilestoneStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  achieved: 'Achieved',
  delayed: 'Delayed',
  cancelled: 'Cancelled',
}

// Tailwind class fragments for status chips (text + subtle bg/border).
export const MILESTONE_STATUS_CLASSES: Record<MilestoneStatus, string> = {
  planned: 'text-sky-200 bg-sky-500/15 border-sky-400/30',
  in_progress: 'text-amber-200 bg-amber-500/15 border-amber-400/30',
  achieved: 'text-emerald-200 bg-emerald-500/15 border-emerald-400/30',
  delayed: 'text-orange-200 bg-orange-500/15 border-orange-400/30',
  cancelled: 'text-rose-200 bg-rose-500/15 border-rose-400/30',
}

// How a timeline state modulates marker appearance.
export const TIME_STATUS_OPACITY: Record<ProjectTimeStatus, number> = {
  future: 0.12,
  planned: 0.85,
  achieved: 1,
  delayed: 0.7,
  cancelled: 0.35,
}

export function orgColor(org: Organization | undefined): string {
  return org?.brandColor ?? '#9ca3af'
}

// Chip and filter group on /deprize. `category` is the unique tech-tree race
// a surface site opens; `indexCategory` is display grouping only.
export function goalIndexCategory(goal: {
  category?: ProjectType
  indexCategory?: ProjectType
}): ProjectType | undefined {
  return goal.category ?? goal.indexCategory
}

// THE ONE PLACE THE BASE IS NOT TRUE SCALE.
//
// Everything at Moon Base Zero is authored and placed at 1:1, and that is the
// point of it — a 38 m camp really does dwarf a 4 m lander, and you can only
// see that if nobody has been resized to look important. But First Tracks
// brought in a field of shoebox-class machines, and at the range a district is
// viewed from (~81 m) a 38 cm Iris is five pixels. Not small: gone. The field
// read as broken rather than as small, which is worse than a scale cheat,
// because a viewer cannot tell "tiny" from "failed to load" — and no camera
// move fixes it while still showing the roster side by side, which is the
// whole purpose of standing a race's entrants on one street.
//
// So hardware below the floor is DRAWN larger than life. Three properties keep
// that from becoming a lie that spreads:
//
//  - Nothing at or above the floor moves. The curve is continuous there, so
//    this cannot quietly resize the rest of the base while fixing the rovers.
//    VIPER sits exactly ON the floor and is therefore untouched, which matters
//    because it stands beside the Blue Moon MK1 that brings it (see BESIDE in
//    models/index.tsx) and is drawn in that lander's own scale.
//  - Order is preserved. An exponent rather than a clamp: FLIP still reads as
//    the big one and Iris as the small one, where Math.max(size, floor) would
//    have flattened the field to a single size and thrown away the most
//    interesting thing about it.
//  - The street plan stays honest. footprintRadiusM is deliberately NOT scaled
//    by this, so lots are still spaced by the ground real hardware occupies.
//
// And the UI says so out loud rather than hoping nobody measures: SCALE_NOTE
// below is shown in the legend.
export const DISPLAY_FLOOR_M = 2.5

// 0.3 rather than a harder squeeze because the result still has to read as an
// ORDERING: it takes First Tracks' true 5.3:1 spread down to about 1.6:1,
// which is compressed but still visibly a spread.
export const DISPLAY_GAMMA = 0.3

// True size in meters -> the size it is drawn at.
export function drawnSizeM(trueSizeM: number): number {
  if (trueSizeM >= DISPLAY_FLOOR_M) return trueSizeM
  return DISPLAY_FLOOR_M * Math.pow(trueSizeM / DISPLAY_FLOOR_M, DISPLAY_GAMMA)
}

// Said in the legend. Names the threshold rather than waving at it, so a
// reader can work out exactly which hardware is affected, and states which
// numbers are still real — the panels quote true dimensions throughout.
export const SCALE_NOTE = `Models are true scale above ${DISPLAY_FLOOR_M} m. Smaller hardware is drawn larger than life so it is visible from the street; relative sizes are kept, and all quoted dimensions are real.`

// What of the layout is NASA's and what is this scene's own. Shown beside SCALE_NOTE.
export const LAYOUT_NOTE =
  'NASA has not picked a site or published a street plan. The distances follow its December 2026 plan, with landers and reactors about a kilometer from the crew. The roads, and rivals standing side by side, are ours.'

// Said on a competitor's own panel, where its model shows something its maker has not
// published: a shape, a size, or a stage that is years away.
const NO_DESIGN = 'We found no published design for this, so the model is our illustration.'

export const MODEL_NOTE: Record<string, string> = {
  ilrs: 'Shown in its planned 2040s configuration. Most of these modules exist only as concept designs, and no dimensions are published.',
  'nasa-artemis-base-camp':
    "Drawn from NASA's Phase Three pictures. NASA has not published dimensions, so sizes are read off those pictures.",
  'thales-mph':
    "Drawn from NASA's picture of the module. No dimensions are published, so sizes are read off that picture.",
  'sierra-space-life':
    "The shell is the size of the ones Sierra has burst-tested: 27 feet across and three floors. Sierra has not shown how it would stand on the Moon, so the legs, lock and stair are our illustration. A long stay would also need shielding, such as a thick bank of soil; NASA's plan does not say yet how that will be done.",
  'astroport-lunatron': NO_DESIGN,
  'redwire-mason': NO_DESIGN,
  'astrobotic-additive-construction': NO_DESIGN,
  'lunar-resources-mre': NO_DESIGN,
  'cislune-lunar-isru': NO_DESIGN,
  'zeno-harmonia': NO_DESIGN,
  'astrobotic-nite': NO_DESIGN,
  'perpetual-atomics-endure': NO_DESIGN,
  'rosatom-lunar-rtg': NO_DESIGN,
  'isro-barc-rhu': NO_DESIGN,
  'im-near-space-network':
    'The service runs from satellites in lunar orbit. The ground station standing here is our illustration.',
  'esa-lunar-pathfinder':
    'Lunar Pathfinder is a satellite in lunar orbit. The user terminal standing here is our illustration.',
  'crescent-parsec':
    'Parsec runs from satellites in lunar orbit. The user terminal standing here is our illustration.',
  'solstar-lunar-wifi': NO_DESIGN,
  'lunar-mass-driver-concept':
    'No design has been published. This is our illustration of the kind of launcher engineers have studied since the 1970s.',
}

// Races that are not settled on the Moon at all.
//
// Almost every capability here is won by hardware standing on the surface, so
// a race with no district usually just means nobody has modelled its hardware
// yet — a gap, and one worth filling. Night Shift is not that, and treating it
// as a gap would misstate the race.
//
// Read its own criteria. A sealed article in a chamber below 100 K and
// 1e-5 torr, nothing crossing the boundary but data, weighed and instrumented
// on day 0, seals checked and files collected on day 15. That is a test
// campaign with two site visits, and the only place it can happen is Earth.
// CAPABILITY_LADDER already says as much on the rung itself ("Chamber proxy
// now · surface night 2028+"); this is the same fact, said where someone
// looking at the Moon can see it.
//
// So Night Shift carries an explicit Earth-side venue note — even though its
// entrants stand on the base for comparison, the panel still has to say where
// the prize is actually decided.
export type EarthSideVenue = {
  /** Short enough for a legend row. */
  chip: string
  /** The panel's answer to "then where does this happen?" */
  note: string
}

export const EARTH_SIDE_VENUE: Record<string, EarthSideVenue> = {
  'shared-night-shift': {
    chip: 'Settled on Earth',
    note:
      'This one is not won on the Moon. The bar is 354 hours — one lunar ' +
      'night — in a thermal-vacuum chamber below 100 K, with nothing crossing ' +
      'the chamber boundary but data. The verifier weighs and seals the ' +
      'article on day 0 and collects the files on day 15. The entrants stand ' +
      'together on the base so you can compare them while they qualify on ' +
      'Earth.',
  },
}

export function earthSideVenue(
  goalId: string | null | undefined
): EarthSideVenue | undefined {
  return goalId ? EARTH_SIDE_VENUE[goalId] : undefined
}

export const LOCATION_PRECISION_LABEL: Record<string, string> = {
  exact: 'Exact location',
  approximate: 'Approximate location',
  region: 'Regional (target area)',
}

export function formatPlace(n: number): string {
  const v = Math.abs(n)
  const mod100 = v % 100
  const mod10 = v % 10
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : mod10 === 1
        ? 'st'
        : mod10 === 2
          ? 'nd'
          : mod10 === 3
            ? 'rd'
            : 'th'
  return `${n}${suffix}`
}
