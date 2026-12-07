/**
 * The order a My Moonbase is built in, and the one thing to do next.
 *
 * A base has eleven races to predict and nothing that says where to begin, so
 * this puts them in the order a real base would arrive: land something,
 * unload it, find water, last the night, and so on up to a crew moving in.
 * Each step is the same three moves: predict the race, place its hardware,
 * and fix anything the placement rules object to.
 *
 * Pure. No React, no network.
 */
import {
  BLAST_CELLS,
  BLAST_PADDED_CELLS,
  COMMS_CELLS,
  HAUL_CREW_ROVER,
  HAUL_ROVER,
  REACTOR_CELLS,
  SHIELD_BRICKS,
  analyzeBase,
  touchesRoad,
  type AnalyzeOptions,
  type Issue,
  type IssueKind,
  type OperationsReport,
} from './operations'
import { CELL_M, type MoonbaseLayout, type PlacedItem } from './grid'

const meters = (cells: number) => `${cells * CELL_M} m`

export type Stage = {
  goalId: string
  /** What the step is, as an instruction. */
  title: string
  /** Why this race, and why now. Shown before it is predicted. */
  why: string
  /** Where its hardware goes. Shown while it is being placed. */
  where: string
}

/** The races in building order. */
export const STAGES: readonly Stage[] = [
  {
    goalId: 'shared-next-landing',
    title: 'Land the first cargo',
    why: 'A base starts with a landing. Pick the lander you think touches down next.',
    where: `Set it toward one edge of the plot. Its engines blast everything within ${meters(
      BLAST_CELLS
    )}, so the rest of the base goes beyond the red ring.`,
  },
  {
    goalId: 'shared-first-tracks',
    title: 'Unload it with a rover',
    why: 'Cargo is no use at the landing site. A rover carries it to the rest of the base.',
    where: `Draw a road from the lander out past its red ring, and park the rover beside that road. A rover carries cargo ${HAUL_ROVER} road tiles.`,
  },
  {
    goalId: 'shared-ice',
    title: 'Find water ice',
    why: 'Water is the reason to build at the south pole. Pick who proves it is there first.',
    where: 'Put it beside a road that has power, outside the red ring.',
  },
  {
    goalId: 'shared-night-shift',
    title: 'Last through the night',
    why: 'Solar arrays stop when the Sun sets, for up to two weeks. Pick what keeps the base alive.',
    where: 'Put it beside a road. It powers everything joined to that road, day and night.',
  },
  {
    goalId: 'shared-lunar-comms',
    title: 'Get connected',
    why: 'Hardware with no link runs degraded. Pick the network that reaches the Moon first.',
    where: `Put it near the middle of your base, beside a powered road. It links everything within ${meters(
      COMMS_CELLS
    )}, shown as the blue ring.`,
  },
  {
    goalId: 'shared-landing-pads',
    title: 'Build a landing pad',
    why: `A pad shrinks a lander's blast zone from ${meters(BLAST_CELLS)} to ${meters(
      BLAST_PADDED_CELLS
    )}, which frees the ground around it.`,
    where: 'Put it on the same road as your lander, with power. The red ring shrinks at once.',
  },
  {
    goalId: 'shared-isru-oxygen',
    title: 'Make oxygen',
    why: 'Oxygen made from regolith is air to breathe and propellant to leave with.',
    where: 'Put it beside a powered road, close enough by road for the rover to supply it.',
  },
  {
    goalId: 'shared-fission-power',
    title: 'Bring a reactor',
    why: 'A reactor is steady power for everything a crew needs.',
    where: `Put it beside a road, at the far side from where the crew will live: habitats keep ${meters(
      REACTOR_CELLS
    )} away, shown as the orange ring. ${SHIELD_BRICKS} pallets of regolith bricks beside it shrink the ring.`,
  },
  {
    goalId: 'shared-crewed-lander',
    title: 'Land a crew',
    why: 'Pick the lander you think carries the first commercial crew down.',
    where: 'A second landing site, with its own red ring. Join it to your roads, clear of what you have built.',
  },
  {
    goalId: 'shared-lunar-rover',
    title: 'Give the crew wheels',
    why: `A crew rover doubles how far cargo travels, to ${HAUL_CREW_ROVER} road tiles.`,
    where: 'Park it beside a powered road.',
  },
  {
    goalId: 'shared-habitat',
    title: 'Move in',
    why: 'The last piece: somewhere for the crew to live.',
    where: 'It needs everything at once: a powered road, comms range, outside every red ring and the orange one, and within reach of a lander.',
  },
]

const STAGE_INDEX = new Map(STAGES.map((stage, index) => [stage.goalId, index]))

/** Building order for the race list. Races this guide does not know go last, in the order given. */
export function compareRacesByStage(a: { id: string }, b: { id: string }): number {
  const order = (id: string) => STAGE_INDEX.get(id) ?? STAGES.length
  return order(a.id) - order(b.id)
}

/** 1-based position of a race in the build order, or undefined. */
export function stageNumber(goalId: string): number | undefined {
  const index = STAGE_INDEX.get(goalId)
  return index === undefined ? undefined : index + 1
}

/** A few words for each cause, for a label beside the pointer. */
export const ISSUE_LABEL: Record<IssueKind, string> = {
  'no-road': 'No road beside it',
  'no-power': 'Its road has no power',
  'solar-only': 'Solar only: stops at night',
  'out-of-range': 'Out of comms range',
  blast: 'Inside a blast zone',
  reactor: 'Too close to the reactor',
  haul: 'Too far by road from a lander',
  'no-lander-road': "Not on a lander's road",
  'no-power-source': 'Nothing makes power yet',
}

// What a later step will put right is not held against the current one.
const FIXABLE_NOW: ReadonlySet<IssueKind> = new Set<IssueKind>([
  'no-road',
  'no-power',
  'out-of-range',
  'blast',
  'reactor',
  'haul',
  'no-lander-road',
])

export type GuideStep =
  | { kind: 'predict'; stage: Stage; number: number }
  | { kind: 'place'; stage: Stage; number: number; projectId: string }
  | { kind: 'fix'; stage: Stage; number: number; itemId: string; text: string }
  /** Hardware is waiting on power and nothing on the plot makes any. */
  | { kind: 'power'; stage: Stage; number: number }
  | { kind: 'done' }

export type StageState = {
  goalId: string
  /** The hardware picked in this race, if any. */
  projectId?: string
  /** Its item on the plot, once placed. */
  itemId?: string
}

/**
 * The first thing left to do, walking the stages in order. A stage is done
 * when its race is predicted, its hardware is placed, and nothing that can be
 * fixed right now is wrong with where it stands.
 */
export function nextStep(states: readonly StageState[], issues: readonly Issue[]): GuideStep {
  const byGoal = new Map(states.map((state) => [state.goalId, state]))
  const starved = issues.some((issue) => issue.kind === 'no-power-source')
  for (let index = 0; index < STAGES.length; index++) {
    const stage = STAGES[index]
    const number = index + 1
    const state = byGoal.get(stage.goalId)
    // A race that cannot be predicted on this chain is not a step.
    if (!state) continue
    if (!state.projectId) return { kind: 'predict', stage, number }
    if (!state.itemId) return { kind: 'place', stage, number, projectId: state.projectId }
    const issue = issues.find(
      (entry) => entry.itemId === state.itemId && FIXABLE_NOW.has(entry.kind)
    )
    if (issue) return { kind: 'fix', stage, number, itemId: state.itemId, text: issue.text }
    // The first thing placed that needs power, with none to give it.
    if (starved && index > 0) return { kind: 'power', stage, number }
  }
  return { kind: 'done' }
}

export type PlacementVerdict = {
  tone: 'good' | 'warn' | 'bad'
  /** Shortest first: what the spot does, then what is wrong with it. */
  lines: string[]
}

const PREVIEW_ID = 'placement-preview'

/**
 * What putting `ghost` on the plot would do, for a label beside the pointer
 * while it is still being carried. Null when the spot makes no difference to
 * how the base runs, as for a boulder.
 */
export function judgePlacement(
  layout: MoonbaseLayout,
  ghost: Omit<PlacedItem, 'id'>,
  options: AnalyzeOptions & { moveId?: string }
): PlacementVerdict | null {
  const id = options.moveId ?? PREVIEW_ID
  const before = analyzeBase(layout, options)
  const after = analyzeBase(
    { ...layout, items: [...layout.items.filter((item) => item.id !== id), { ...ghost, id }] },
    options
  )

  const own = [...new Set(after.issues.filter((issue) => issue.itemId === id).map((i) => i.kind))]
  const known = new Set(before.issues.map((issue) => `${issue.itemId}:${issue.kind}`))
  const caused = after.issues.filter(
    (issue) => issue.itemId && issue.itemId !== id && !known.has(`${issue.itemId}:${issue.kind}`)
  ).length

  const lines: string[] = []
  const hasJob = after.items.has(id)
  if (ghost.kind === 'decor' && ghost.ref === 'solar-array') {
    lines.push(
      touchesRoad(ghost, layout.roads)
        ? 'Powers this road in daylight'
        : 'Not touching a road: powers nothing'
    )
  } else if (ghost.kind === 'decor' && ghost.ref === 'bricks') {
    const shields = (report: OperationsReport) => report.reactorZones.filter((z) => z.eased).length
    if (shields(after) > shields(before)) lines.push('Shields the reactor')
    else if (after.reactorZones.length > 0) {
      lines.push(`${SHIELD_BRICKS} pallets beside a reactor shield it`)
    }
  } else if (hasJob && own.length === 0) {
    lines.push('Works here')
  }
  for (const kind of own) lines.push(ISSUE_LABEL[kind])
  if (caused > 0) {
    lines.push(caused === 1 ? 'Causes 1 problem nearby' : `Causes ${caused} problems nearby`)
  }
  if (after.percent !== before.percent) {
    lines.push(`Running ${before.percent}% → ${after.percent}%`)
  }
  if (lines.length === 0) return null

  const dead = own.includes('no-power') || (own.includes('no-road') && after.items.get(id) === 'off')
  const tone =
    dead || after.percent < before.percent
      ? 'bad'
      : own.length > 0 || caused > 0 || lines[0].startsWith('Not touching')
      ? 'warn'
      : 'good'
  return { tone, lines }
}

export const ROAD_TIP =
  'Roads carry power and cargo. Hardware only works with a road tile touching one of its sides, so run a road past everything and join it to your power.'

const SCENERY_TIP = 'Scenery. It has no effect on how the base runs.'

/** Where a piece of scenery goes, or that it does not matter. */
export function decorTip(id: string): string {
  if (id === 'solar-array') {
    return 'Powers every road it touches, in daylight only. Set it against a road.'
  }
  if (id === 'bricks') {
    return `${SHIELD_BRICKS} pallets beside a reactor shield it, which shrinks its orange ring.`
  }
  return SCENERY_TIP
}
