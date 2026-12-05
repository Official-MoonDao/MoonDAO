/**
 * Whether a My Moonbase layout would work as a base.
 *
 * Every predictable race gives its hardware a job: landers deliver, rovers
 * haul, reactors power, and so on. A handful of placement rules, each taken
 * from how a real surface base is planned, decide how well each job runs:
 *
 *   - Roads are the network. Power and cargo both travel along them.
 *   - A lander has a blast zone. A pad builder on its roads shrinks it.
 *   - Habitats keep clear of a reactor, unless regolith bricks shield it.
 *   - Comms reach a fixed distance. Hardware outside it runs degraded.
 *   - Cargo is hauled from a lander by road, as far as the rover can reach.
 *
 * The result is one number, Operational %, the average of the nine jobs, and
 * a list of what is holding it down.
 *
 * Distances are in cells. Pure. No React, three or DOM.
 */
import { CELL_M, cellKey, parseCellKey, type MoonbaseLayout, type PlacedItem } from './grid'

export type Job =
  | 'delivery'
  | 'pads'
  | 'hauling'
  | 'night'
  | 'fission'
  | 'prospecting'
  | 'oxygen'
  | 'habitat'
  | 'comms'

export type JobDef = {
  id: Job
  label: string
  /** Races whose hardware does this job. */
  goalIds: readonly string[]
  /** What the job adds to a base, in one line. */
  does: string
  /** Shown while nothing on the plot does it. */
  missing: string
}

/** Blast zone around a lander, from the edge of its footprint. */
export const BLAST_CELLS = 5
/** The same, once a pad builder shares the lander's roads. */
export const BLAST_PADDED_CELLS = 1
/** How far a habitat stays from a reactor, from the edge of the reactor. */
export const REACTOR_CELLS = 8
/** The same, once the reactor is shielded. */
export const REACTOR_SHIELDED_CELLS = 3
/** Regolith brick pallets beside a reactor that count as a shield. */
export const SHIELD_BRICKS = 4
/** Comms reach, from the edge of the antenna's footprint. */
export const COMMS_CELLS = 12
/** Road tiles cargo travels with no rover, a small rover and a crew rover. */
export const HAUL_BY_HAND = 8
export const HAUL_ROVER = 25
export const HAUL_CREW_ROVER = 50

const CREW_ROVER_GOAL = 'shared-lunar-rover'

const SOLAR_ONLY = 0.6
const OUT_OF_RANGE = 0.6
const IN_BLAST = 0.5
const NEAR_REACTOR = 0.5
const NOT_HAULED = 0.6
const OFF_ROAD = 0.5
const NO_LANDER_TO_PAD = 0.5

const meters = (cells: number) => `${cells * CELL_M} m`

export const JOBS: readonly JobDef[] = [
  {
    id: 'delivery',
    label: 'Delivery',
    goalIds: ['shared-next-landing', 'shared-crewed-lander'],
    does: 'Lands the cargo the rest of the base is built from.',
    missing: 'No lander on the plot, so nothing is delivered.',
  },
  {
    id: 'pads',
    label: 'Landing pad',
    goalIds: ['shared-landing-pads'],
    does: `Shrinks a lander's blast zone from ${meters(BLAST_CELLS)} to ${meters(
      BLAST_PADDED_CELLS
    )}.`,
    missing: 'No pad builder, so every lander keeps its full blast zone.',
  },
  {
    id: 'hauling',
    label: 'Hauling',
    goalIds: ['shared-first-tracks', CREW_ROVER_GOAL],
    does: 'Carries cargo from the lander along the roads.',
    missing: `No rover, so cargo only travels ${HAUL_BY_HAND} road tiles.`,
  },
  {
    id: 'night',
    label: 'Night power',
    goalIds: ['shared-night-shift'],
    does: 'Keeps its roads powered through the lunar night.',
    missing: 'Nothing here survives the lunar night.',
  },
  {
    id: 'fission',
    label: 'Reactor',
    goalIds: ['shared-fission-power'],
    does: 'Powers its roads day and night. Habitats keep clear of it.',
    missing: 'No reactor on the plot.',
  },
  {
    id: 'prospecting',
    label: 'Prospecting',
    goalIds: ['shared-ice'],
    does: 'Finds the water ice the base will run on.',
    missing: 'Nothing is looking for water ice.',
  },
  {
    id: 'oxygen',
    label: 'Oxygen',
    goalIds: ['shared-isru-oxygen'],
    does: 'Turns regolith into oxygen.',
    missing: 'Nothing is making oxygen.',
  },
  {
    id: 'habitat',
    label: 'Habitat',
    goalIds: ['shared-habitat'],
    does: 'Where the crew lives.',
    missing: 'Nowhere for a crew to live.',
  },
  {
    id: 'comms',
    label: 'Comms',
    goalIds: ['shared-lunar-comms'],
    does: `Links everything within ${meters(COMMS_CELLS)}.`,
    missing: 'No comms, so everything else runs degraded.',
  },
]

export type Role = { job: Job; goalId: string }

/** The jobs each piece of hardware does, from the races it stands in. */
export function assetRoles(
  goals: readonly { id: string; projectIds: readonly string[] }[]
): Map<string, Role[]> {
  const jobOf = new Map<string, Job>()
  for (const def of JOBS) for (const goalId of def.goalIds) jobOf.set(goalId, def.id)
  const roles = new Map<string, Role[]>()
  for (const goal of goals) {
    const job = jobOf.get(goal.id)
    if (!job) continue
    for (const projectId of goal.projectIds) {
      const list = roles.get(projectId) ?? []
      if (!list.some((role) => role.job === job && role.goalId === goal.id)) {
        list.push({ job, goalId: goal.id })
      }
      roles.set(projectId, list)
    }
  }
  return roles
}

export type IssueKind =
  | 'no-road'
  | 'no-power'
  | 'solar-only'
  | 'out-of-range'
  | 'blast'
  | 'reactor'
  | 'haul'
  | 'no-lander-road'
  | 'no-power-source'

export type Issue = {
  kind: IssueKind
  /** The item to look at. Unset for a problem with the whole plot. */
  itemId?: string
  text: string
  /** Points of Operational % this costs. Zero when it limits hardware that is not carrying its job. */
  loss: number
}

export type JobStatus = {
  job: Job
  /** 0 to 1. Zero when nothing on the plot does the job. */
  level: number
  /** The item doing it best. Unset when nothing does. */
  itemId?: string
}

export type ItemState = 'running' | 'limited' | 'off'

export type Zone = {
  itemId: string
  /** Center, in cells from the plot's min corner. */
  x: number
  z: number
  /** From the center, in cells. */
  radius: number
  /** A blast zone a pad has shrunk, a shielded reactor, or comms with power. */
  eased: boolean
}

export type OperationsReport = {
  /** 0 to 100. */
  percent: number
  /** One per job, in `JOBS` order. */
  jobs: JobStatus[]
  /** Worst first. */
  issues: Issue[]
  /** How each piece of hardware with a job is doing. */
  items: Map<string, ItemState>
  /** Power on each road tile: 0 none, 0.6 daylight only, 1 day and night. */
  roadPower: Map<string, number>
  blastZones: Zone[]
  reactorZones: Zone[]
  commsZones: Zone[]
}

type Box = { x: number; z: number; span: number }

/**
 * How far `target` is outside a zone of `radius` cells around `source`.
 * Negative when part of it is inside.
 */
function clearance(source: Box, radius: number, target: Box): number {
  const cx = source.x + source.span / 2
  const cz = source.z + source.span / 2
  const nx = Math.min(target.x + target.span, Math.max(target.x, cx))
  const nz = Math.min(target.z + target.span, Math.max(target.z, cz))
  return Math.hypot(cx - nx, cz - nz) - (source.span / 2 + radius)
}

function zoneOf(item: PlacedItem, radius: number, eased: boolean): Zone {
  return {
    itemId: item.id,
    x: item.x + item.span / 2,
    z: item.z + item.span / 2,
    radius: item.span / 2 + radius,
    eased,
  }
}

const NEIGHBORS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const

/** Road tiles that touch a side of the footprint. */
function roadsBeside(item: Box, roads: ReadonlySet<string>): string[] {
  const keys: string[] = []
  const add = (x: number, z: number) => {
    const key = cellKey(x, z)
    if (roads.has(key)) keys.push(key)
  }
  for (let i = 0; i < item.span; i++) {
    add(item.x + i, item.z - 1)
    add(item.x + i, item.z + item.span)
    add(item.x - 1, item.z + i)
    add(item.x + item.span, item.z + i)
  }
  return keys
}

/** A number per road tile, the same for every tile joined to it. */
function roadNetworks(roads: ReadonlySet<string>): Map<string, number> {
  const network = new Map<string, number>()
  let next = 0
  for (const start of roads) {
    if (network.has(start)) continue
    const id = next++
    const queue = [start]
    network.set(start, id)
    while (queue.length) {
      const cell = parseCellKey(queue.pop() as string)
      if (!cell) continue
      for (const [dx, dz] of NEIGHBORS) {
        const key = cellKey(cell.x + dx, cell.z + dz)
        if (roads.has(key) && !network.has(key)) {
          network.set(key, id)
          queue.push(key)
        }
      }
    }
  }
  return network
}

/** Road tiles from the nearest of `starts`, for every tile a road reaches. */
function roadDistances(roads: ReadonlySet<string>, starts: readonly string[]): Map<string, number> {
  const distance = new Map<string, number>()
  let frontier: string[] = []
  for (const key of starts) {
    if (!distance.has(key)) {
      distance.set(key, 1)
      frontier.push(key)
    }
  }
  while (frontier.length) {
    const nextFrontier: string[] = []
    for (const key of frontier) {
      const cell = parseCellKey(key)
      if (!cell) continue
      const d = distance.get(key) as number
      for (const [dx, dz] of NEIGHBORS) {
        const neighbor = cellKey(cell.x + dx, cell.z + dz)
        if (roads.has(neighbor) && !distance.has(neighbor)) {
          distance.set(neighbor, d + 1)
          nextFrontier.push(neighbor)
        }
      }
    }
    frontier = nextFrontier
  }
  return distance
}

type Factor = { kind: IssueKind; factor: number; text: string }

export type AnalyzeOptions = {
  /** The jobs a piece of hardware does. See `assetRoles`. */
  rolesOf: (ref: string) => readonly Role[] | undefined
  /** What to call an item in the advice. */
  nameOf: (item: PlacedItem) => string
  /** Placed hardware that is not standing: lots held for a prediction that was changed. */
  inactiveIds?: ReadonlySet<string>
}

export function analyzeBase(layout: MoonbaseLayout, options: AnalyzeOptions): OperationsReport {
  const { rolesOf, nameOf, inactiveIds } = options
  const roads = new Set(layout.roads)
  const network = roadNetworks(roads)

  const active = layout.items.filter((item) => !inactiveIds?.has(item.id))
  const roles = new Map<string, readonly Role[]>()
  for (const item of active) {
    if (item.kind === 'asset') roles.set(item.id, rolesOf(item.ref) ?? [])
  }
  const does = (item: PlacedItem, job: Job) =>
    (roles.get(item.id) ?? []).some((role) => role.job === job)
  const withJob = (job: Job) => active.filter((item) => does(item, job))

  const beside = new Map<string, string[]>()
  const networksOf = new Map<string, Set<number>>()
  for (const item of active) {
    const keys = roadsBeside(item, roads)
    beside.set(item.id, keys)
    networksOf.set(item.id, new Set(keys.map((key) => network.get(key) as number)))
  }
  const sharesRoad = (a: PlacedItem, b: PlacedItem) => {
    const mine = networksOf.get(a.id) as Set<number>
    for (const id of networksOf.get(b.id) as Set<number>) if (mine.has(id)) return true
    return false
  }

  // Power. A source feeds every road joined to one it stands beside.
  const isSource = (item: PlacedItem) => does(item, 'fission') || does(item, 'night')
  const solar = active.filter((item) => item.kind === 'decor' && item.ref === 'solar-array')
  const anyPowerSource = solar.length > 0 || active.some(isSource)
  const networkPower = new Map<number, number>()
  const feed = (item: PlacedItem, power: number) => {
    for (const id of networksOf.get(item.id) as Set<number>) {
      networkPower.set(id, Math.max(networkPower.get(id) ?? 0, power))
    }
  }
  for (const item of solar) feed(item, SOLAR_ONLY)
  for (const item of active) if (isSource(item)) feed(item, 1)
  const powerAt = (item: PlacedItem) => {
    let power = 0
    for (const id of networksOf.get(item.id) as Set<number>) {
      power = Math.max(power, networkPower.get(id) ?? 0)
    }
    return power
  }
  const roadPower = new Map<string, number>()
  for (const [key, id] of network) roadPower.set(key, networkPower.get(id) ?? 0)

  // Landers and the pads that tame them.
  const landers = withJob('delivery')
  const padBuilders = withJob('pads')
  const padded = (lander: PlacedItem) =>
    padBuilders.some((builder) => powerAt(builder) > 0 && sharesRoad(builder, lander))
  const blastZones = landers.map((lander) => {
    const eased = padded(lander)
    return zoneOf(lander, eased ? BLAST_PADDED_CELLS : BLAST_CELLS, eased)
  })
  const blastOn = (item: PlacedItem) => {
    let worst: { lander: PlacedItem; by: number; eased: boolean } | undefined
    for (const lander of landers) {
      const eased = padded(lander)
      const by = -clearance(lander, eased ? BLAST_PADDED_CELLS : BLAST_CELLS, item)
      if (by > 1e-9 && (!worst || by > worst.by)) worst = { lander, by, eased }
    }
    return worst
  }

  // Reactors and their shielding.
  const bricks = active.filter((item) => item.kind === 'decor' && item.ref === 'bricks')
  const reactors = withJob('fission')
  const shielded = (reactor: PlacedItem) =>
    bricks.filter((pallet) => clearance(reactor, 1, pallet) < -1e-9).length >= SHIELD_BRICKS
  const reactorZones = reactors.map((reactor) => {
    const eased = shielded(reactor)
    return zoneOf(reactor, eased ? REACTOR_SHIELDED_CELLS : REACTOR_CELLS, eased)
  })
  const reactorOn = (item: PlacedItem) => {
    let worst: { reactor: PlacedItem; by: number; eased: boolean } | undefined
    for (const reactor of reactors) {
      if (reactor.id === item.id) continue
      const eased = shielded(reactor)
      const by = -clearance(reactor, eased ? REACTOR_SHIELDED_CELLS : REACTOR_CELLS, item)
      if (by > 1e-9 && (!worst || by > worst.by)) worst = { reactor, by, eased }
    }
    return worst
  }

  // Comms. An antenna with no power links nothing.
  const antennas = withJob('comms')
  const live = antennas.filter((antenna) => powerAt(antenna) > 0)
  const commsZones = antennas.map((antenna) =>
    zoneOf(antenna, COMMS_CELLS, powerAt(antenna) > 0)
  )
  const inRange = (item: PlacedItem) =>
    live.some((antenna) => antenna.id === item.id || clearance(antenna, COMMS_CELLS, item) < -1e-9)

  // Hauling. Cargo starts at the road beside a lander.
  const rovers = withJob('hauling').filter((rover) => powerAt(rover) > 0)
  const haulRange = rovers.reduce((range, rover) => {
    const crew = (roles.get(rover.id) ?? []).some((role) => role.goalId === CREW_ROVER_GOAL)
    return Math.max(range, crew ? HAUL_CREW_ROVER : HAUL_ROVER)
  }, HAUL_BY_HAND)
  const fromLander = roadDistances(
    roads,
    landers.flatMap((lander) => beside.get(lander.id) as string[])
  )
  /** Road tiles to the nearest lander, 0 when one is alongside, Infinity when no road joins them. */
  const haulTo = (item: PlacedItem) => {
    if (landers.some((lander) => clearance(lander, 1, item) < -1e-9)) return 0
    let best = Infinity
    for (const key of beside.get(item.id) as string[]) {
      best = Math.min(best, fromLander.get(key) ?? Infinity)
    }
    return best
  }

  const cellsAway = (by: number) => {
    const cells = Math.ceil(by - 1e-9)
    return `${cells} ${cells === 1 ? 'cell' : 'cells'}`
  }

  const powerFactor = (item: PlacedItem, name: string): Factor | null => {
    if ((beside.get(item.id) as string[]).length === 0) {
      return { kind: 'no-road', factor: 0, text: `${name} is not beside a road, so no power reaches it.` }
    }
    const power = powerAt(item)
    if (power === 0) {
      return {
        kind: 'no-power',
        factor: 0,
        text: `${name} has no power. Join its road to a reactor, a night power unit or a solar array.`,
      }
    }
    if (power < 1) {
      return {
        kind: 'solar-only',
        factor: power,
        text: `${name} runs on solar alone and stops at night. Add a reactor or a night power unit to its roads.`,
      }
    }
    return null
  }
  const commsFactor = (item: PlacedItem, name: string): Factor | null =>
    inRange(item)
      ? null
      : {
          kind: 'out-of-range',
          factor: OUT_OF_RANGE,
          text:
            live.length > 0
              ? `${name} is out of comms range.`
              : `${name} has no comms link: the antenna has no power.`,
        }
  const blastFactor = (item: PlacedItem, name: string): Factor | null => {
    const hit = blastOn(item)
    if (!hit) return null
    return {
      kind: 'blast',
      factor: IN_BLAST,
      text: `${name} is inside the blast zone of ${nameOf(hit.lander)}. Move it ${cellsAway(hit.by)} away${
        hit.eased ? '.' : ', or put a pad builder on the same roads.'
      }`,
    }
  }
  const reactorFactor = (item: PlacedItem, name: string): Factor | null => {
    const hit = reactorOn(item)
    if (!hit) return null
    return {
      kind: 'reactor',
      factor: NEAR_REACTOR,
      text: `${name} is too close to ${nameOf(hit.reactor)}. Move it ${cellsAway(hit.by)} away${
        hit.eased ? '.' : `, or set ${SHIELD_BRICKS} pallets of regolith bricks beside the reactor.`
      }`,
    }
  }
  const haulFactor = (item: PlacedItem, name: string): Factor | null => {
    if (landers.length === 0) {
      return { kind: 'haul', factor: NOT_HAULED, text: `${name} has no lander delivering to it.` }
    }
    const tiles = haulTo(item)
    if (tiles <= haulRange) return null
    return {
      kind: 'haul',
      factor: NOT_HAULED,
      text:
        tiles === Infinity
          ? `No road joins ${name} to a lander, so nothing is delivered to it.`
          : `${name} is ${tiles} road tiles from a lander. ${
              rovers.length > 0 ? 'Your rover reaches' : 'With no working rover, cargo travels'
            } ${haulRange}.`,
    }
  }
  const offRoad = (item: PlacedItem, text: string): Factor | null =>
    (beside.get(item.id) as string[]).length > 0
      ? null
      : { kind: 'no-road', factor: OFF_ROAD, text }

  const factorsFor = (item: PlacedItem, job: Job): Factor[] => {
    const name = nameOf(item)
    const found: (Factor | null)[] = []
    switch (job) {
      case 'delivery':
        found.push(
          offRoad(item, `${name} is not beside a road, so its cargo has no way out.`),
          commsFactor(item, name)
        )
        break
      case 'night':
      case 'fission':
        found.push(
          offRoad(item, `${name} is not beside a road, so it powers nothing.`),
          blastFactor(item, name)
        )
        break
      case 'comms':
        found.push(powerFactor(item, name), blastFactor(item, name))
        break
      case 'pads':
        found.push(powerFactor(item, name), commsFactor(item, name))
        if (landers.length > 0 && !landers.some((lander) => sharesRoad(item, lander))) {
          found.push({
            kind: 'no-lander-road',
            factor: NO_LANDER_TO_PAD,
            text: `${name} shares no road with a lander, so it has no pad to build.`,
          })
        }
        break
      case 'hauling':
      case 'prospecting':
        found.push(powerFactor(item, name), commsFactor(item, name), blastFactor(item, name))
        break
      case 'oxygen':
        found.push(
          powerFactor(item, name),
          commsFactor(item, name),
          blastFactor(item, name),
          haulFactor(item, name)
        )
        break
      case 'habitat':
        found.push(
          powerFactor(item, name),
          commsFactor(item, name),
          blastFactor(item, name),
          reactorFactor(item, name),
          haulFactor(item, name)
        )
        break
    }
    return found.filter((factor): factor is Factor => factor !== null)
  }

  type Run = { item: PlacedItem; job: Job; level: number; factors: Factor[] }
  const runs: Run[] = []
  for (const item of active) {
    for (const role of roles.get(item.id) ?? []) {
      if (runs.some((run) => run.item.id === item.id && run.job === role.job)) continue
      const factors = factorsFor(item, role.job)
      runs.push({
        item,
        job: role.job,
        level: factors.reduce((level, factor) => level * factor.factor, 1),
        factors,
      })
    }
  }

  const best = new Map<Job, Run>()
  for (const run of runs) {
    const current = best.get(run.job)
    if (!current || run.level > current.level) best.set(run.job, run)
  }
  const jobs: JobStatus[] = JOBS.map((def) => {
    const run = best.get(def.id)
    return run ? { job: def.id, level: run.level, itemId: run.item.id } : { job: def.id, level: 0 }
  })
  const share = 100 / JOBS.length
  const percent = Math.round(jobs.reduce((sum, job) => sum + job.level, 0) * share)

  const items = new Map<string, ItemState>()
  for (const run of runs) {
    const state: ItemState = run.level === 0 ? 'off' : run.level < 1 ? 'limited' : 'running'
    const current = items.get(run.item.id)
    if (!current || state === 'off' || (state === 'limited' && current === 'running')) {
      items.set(run.item.id, state)
    }
  }

  // One line per item and cause, however many jobs it costs.
  const byKey = new Map<string, Issue>()
  let unpowered = 0
  for (const run of runs) {
    const carrying = best.get(run.job) === run
    for (const factor of run.factors) {
      const without = run.factors.reduce(
        (level, other) => (other === factor ? level : level * other.factor),
        1
      )
      const loss = carrying ? (without - run.level) * share : 0
      // With no source anywhere, one line says so in place of one per item.
      if (factor.kind === 'no-power' && !anyPowerSource) {
        unpowered += loss
        continue
      }
      // The missing comms job already says everything runs degraded.
      if (factor.kind === 'out-of-range' && antennas.length === 0) continue
      const key = `${run.item.id}:${factor.kind}`
      const existing = byKey.get(key)
      if (existing) existing.loss += loss
      else byKey.set(key, { kind: factor.kind, itemId: run.item.id, text: factor.text, loss })
    }
  }
  const issues = [...byKey.values()]
  if (!anyPowerSource && runs.some((run) => run.factors.some((f) => f.kind === 'no-power'))) {
    issues.push({
      kind: 'no-power-source',
      text: 'Nothing on the plot makes power. Predict Night Shift or the reactor race, or place a solar array beside a road.',
      loss: unpowered,
    })
  }
  for (const issue of issues) issue.loss = Math.round(issue.loss)
  issues.sort((a, b) => b.loss - a.loss)

  return { percent, jobs, issues, items, roadPower, blastZones, reactorZones, commsZones }
}

/** True when a road tile touches a side of the footprint. */
export function touchesRoad(
  footprint: { x: number; z: number; span: number },
  roads: readonly string[]
): boolean {
  return roadsBeside(footprint, new Set(roads)).length > 0
}
