/**
 * Moon Base Zero street plan (headless, mocha + chai).
 *
 * The plan is geometry that nothing on screen will tell you has broken. Add a
 * fourth competitor to a race and two lots quietly overlap, and what you see is
 * one reactor standing inside another; move a block and its lots stand on open
 * regolith. So the invariants are asserted here: no two plots touch, every plot
 * fronts a street at the same setback, every block's streets run its full
 * length, Main Avenue runs past both ends of the settlement, and the districts
 * clear each other.
 *
 * The plan is a TOWN on a grid, a LANDING GROUND a kilometer down the haul road and
 * REACTORS a kilometer the other way, the distances NASA's Moon Base plan draws. The
 * town is Main Avenue, an avenue either side of it, and cross streets square to all
 * three, with each of its districts on a block of its own — so
 * the setback checks below are stated in the frame of the street a lot actually
 * FRONTS rather than in Main Avenue's. A lot on the back of a block is 80 m off
 * Main Avenue, so its offset from Main Avenue says nothing about its setback.
 *
 * The shape of the layout is asserted directly rather than left to the eye,
 * because the layout was reworked precisely to get it and regressing it would
 * look fine in a screenshot: every street in town on one of two square axes, districts
 * on blocks rather than strung down one road, and town on both sides of Main Avenue.
 *
 * What each race really puts on this ground is tested in scripts/moonbase-layout.test.ts.
 */

import { expect } from 'chai'
import {
  DISPLAY_FLOOR_M,
  drawnSizeM,
} from '@/lib/lunar-atlas/display'
import { SEED_ATLAS } from '@/lib/lunar-atlas'
import { plotGroundM } from '@/lib/lunar-atlas/footprints'
import {
  BASE_PLAN,
  BASE_STREETS,
  BRANCH_TAIL_M,
  CITY_BLOCKS,
  CREWED_PADS,
  CREWED_PAD_R_M,
  CROSS_STREET_ALONG_M,
  CROSS_STREET_BEARING_DEG,
  DISTRICT_GAP_M,
  GRID_PITCH_M,
  NORTH_AVENUE_ACROSS_M,
  OUTPOST_MIN_M,
  PATROL,
  RACE_PLAN,
  RANK_AVENUE,
  RANK_LANE,
  RANK_MAIN,
  RANK_STREET,
  ROAD_HALF_M,
  ROAD_RUNS,
  SETBACK_M,
  SOLAR_ARRAYS,
  solarArrayKey,
  SOLAR_ARRAY_R_M,
  SOLAR_BLANKET_W_M,
  SOLAR_BOTTOM_M,
  SOLAR_FARM_ZONES,
  SOLAR_GAP_M,
  SOLAR_PITCH_M,
  SOLAR_SHADOW_PITCH_M,
  SPINE_BEARING_DEG,
  SPINE_END_M,
  SPINE_START_M,
  TOWN_START_ALONG_M,
  at,
  blockGround,
  crewedPadOf,
  dirFor,
  distToRoadM,
  districtAlongM,
  districtExtentM,
  districtGround,
  districtRoads,
  districtSlots,
  frontingRoad,
  inTown,
  onRoad,
  shuttleAt,
  shuttleLapM,
  spineCoords,
  withinDistrictGround,
  zoneGapM,
  type CityBlock,
  type Plot,
  type SitePlan,
} from '../../../lib/lunar-atlas/baseplan'
import { SUN_LOCAL_BEARING_DEG } from '../../../lib/lunar-atlas/sun'
import {
  BREACH_LOT_RADIUS_M,
  TRACK_CORRIDOR_HALF_M,
  TRACK_DECK_CLEAR_M,
  TRACK_HEADING_DEG,
  TRACK_LENGTH_M,
  TRACK_SPLAY,
  bentLegs,
  trackBentStations,
  trackDeckY,
  trackLegHeights,
} from '../../../lib/lunar-atlas/trackplan'
import type { ProjectType } from '../../../lib/lunar-atlas/types'

const plots = (...radii: number[]): Plot[] =>
  radii.map((radiusM, i) => ({ id: `p${i}`, radiusM }))

// A terminus district at the end of its own branch, which is the default
// everything else is measured against.
//
// Both the crossing and the bearing are chosen to be awkward. `along` 120
// rather than 0, because at the origin the spine's frame and the map frame share
// a centre and a check written in the wrong one would still pass. And a bearing
// of 150 deg, which is neither the spine's nor square to it, because those are
// the two values that let a frame error cancel: a branch on the spine's own
// bearing makes `along` and `across` agree between the two frames, and a
// perpendicular one makes them swap cleanly.
const FIXTURE_ALONG_M = 120
const FIXTURE_BEARING_DEG = 150
const FIXTURE_LENGTH_M = 90
const terminus = (over: Partial<SitePlan> = {}): SitePlan => {
  const branch = {
    bearingDeg: FIXTURE_BEARING_DEG,
    lengthM: FIXTURE_LENGTH_M,
    ...over.branch,
  }
  const crossing = at(FIXTURE_ALONG_M)
  const [de, dn] = dirFor(branch.bearingDeg)
  return {
    east: crossing.east + de * branch.lengthM,
    north: crossing.north + dn * branch.lengthM,
    alongM: FIXTURE_ALONG_M,
    turn: 0,
    ...over,
    branch,
  }
}

// A plot's position in the frame of the road it FRONTS: `along` measured out
// from the point that road's centreline ends — so a positive value is past the
// dead end, where the head plot stands, and a negative one is back down the
// approach — and `across` to the left of that road's outbound direction.
//
// This is the frame nearly every assertion below is written in, and it replaced
// one written in the spine's frame. That was the right frame while every
// district straddled the spine; now that the comms race stands at the end of a
// 145 m branch on a bearing 80 deg off it, a lot's offset from the spine is a
// number with no meaning at all.
const onItsRoad = (plan: SitePlan, slot: { east: number; north: number }) => {
  const road = frontingRoad(plan, slot)
  const [de, dn] = dirFor(road.bearingDeg)
  return {
    alongM:
      (slot.east - road.head.east) * de + (slot.north - road.head.north) * dn,
    acrossM: road.acrossM,
  }
}

// Closest approach between the EDGES of every pair of plots, which is the
// number that matters: plots are spaced from their edges, not their centres.
function tightestGap(plan: SitePlan, list: Plot[]): number {
  const slots = districtSlots(plan, list)
  let min = Infinity
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = slots.get(list[i].id)!
      const b = slots.get(list[j].id)!
      const d = Math.hypot(a.east - b.east, a.north - b.north)
      min = Math.min(min, d - list[i].radiusM - list[j].radiusM)
    }
  }
  return min
}

// The field each district is laid out for: the race that declares its hardware type, or
// the one race that runs it. Straight from the dataset and the model layer's own
// footprints, so a new competitor or a bigger machine is tested the day it lands. A crewed
// lander stands on its own pad and is not packed.
const fieldOf = (category: ProjectType): Plot[] => {
  const byId = new Map(SEED_ATLAS.projects.map((p) => [p.id, p]))
  const race =
    SEED_ATLAS.sharedGoals.find((g) => g.category === category) ??
    SEED_ATLAS.sharedGoals.find((g) => byId.get(g.projectIds[0])?.type === category)
  return (race?.projectIds ?? [])
    .map((id) => byId.get(id)!)
    .filter((p) => p.type !== 'orbital' && !crewedPadOf(p.id))
    .map((p) => ({ id: p.id, radiusM: plotGroundM(p)! }))
}
const ROSTERS = Object.fromEntries(
  (Object.keys(BASE_PLAN) as ProjectType[]).map((category) => [category, fieldOf(category)])
) as Record<ProjectType, Plot[]>

const races = Object.entries(ROSTERS) as [ProjectType, Plot[]][]

// How far a district's ground actually reaches once its real roster is packed,
// in the frame of the roads it fronts:
//
//   lateral — the furthest any plot's edge gets from the centreline of its own
//             road. This is what `block` has to cover, because the keep-out is
//             a capsule along that road (see districtGround).
//   ahead   — the furthest any plot's edge gets PAST the dead end of its road,
//             which is where the head plot stands.
//   behind  — the furthest back down the approach any plot's edge reaches,
//             which is what the road has to be long enough to serve.
//
// All three are checked against hand-set numbers and the rosters are not hand-
// set, so this is what keeps them honest. Every district's ground is its own
// competitors' and nothing else's.
function districtNeed(category: ProjectType, field: Plot[]) {
  const plan = BASE_PLAN[category]!
  const slots = districtSlots(plan, field)
  let lateral = 0
  let ahead = 0
  let behind = 0
  for (const plot of field) {
    const here = onItsRoad(plan, slots.get(plot.id)!)
    lateral = Math.max(lateral, Math.abs(here.acrossM) + plot.radiusM)
    ahead = Math.max(ahead, here.alongM + plot.radiusM)
    behind = Math.max(behind, -here.alongM + plot.radiusM)
  }
  return { lateral, ahead, behind }
}

// True if a point stands on ONE named district's ground — the per-district form
// of withinDistrictGround, which only answers for the base as a whole. Needed
// because the guideway legitimately stands on its own district and must clear
// everyone else's.
function onDistrictGround(
  category: ProjectType,
  east: number,
  north: number,
  marginM: number
): boolean {
  return districtGround(BASE_PLAN[category]!).some(
    (z) => zoneGapM(z, east, north) <= marginM
  )
}

describe('moon base zero street plan', () => {
  describe('districtSlots', () => {
    it('stands a lone competitor at the head of its road, not in the turning circle', () => {
      const plan = terminus()
      const only = districtSlots(plan, plots(5)).get('p0')!
      const here = onItsRoad(plan, only)
      // Dead ahead at the end of the road, square across it.
      expect(here.acrossM, 'on the centreline').to.be.closeTo(0, 1e-9)
      // And clear of the pavement: the tail, then the turning circle, then its
      // own setback. Standing at the district centre itself would put it in the
      // middle of that circle.
      expect(here.alongM, 'past the pavement').to.be.closeTo(
        BRANCH_TAIL_M + ROAD_HALF_M + SETBACK_M + 5,
        1e-9
      )
    })

    it('keeps every plot clear of every other, for any size of field', () => {
      // Mixed radii matter most; equal circles are the easy case. Five and six
      // exercise the approach filling back down both sides of the road, which
      // is the path a race that gains competitors will take.
      const fields = [
        plots(9.5, 9.5),
        plots(31.2, 9.6),
        plots(11, 11, 4),
        plots(6.3, 6.3, 6.3, 6.3),
        plots(19, 6, 6, 6, 6),
        plots(2.3, 2.1, 2.2, 8, 15, 3),
      ]
      for (const field of fields) {
        expect(
          tightestGap(terminus(), field),
          `field of ${field.length}`
        ).to.be.greaterThan(DISTRICT_GAP_M)
      }
    })

    it('sends a spur field round the corner rather than further down the road', () => {
      // The point of the spur tier: the smallest competitors get their own dead
      // end instead of a place in a line of five. Without it, a big roster packs
      // as a terrace, which is what the layout was reworked to stop.
      const withSpur = terminus({
        branch: {
          bearingDeg: FIXTURE_BEARING_DEG,
          lengthM: FIXTURE_LENGTH_M,
          spur: { atM: 40, bearingDeg: 60, lengthM: 30, takes: 2 },
        },
      })
      const field = plots(12, 9, 7, 3, 2)
      const slots = districtSlots(withSpur, field)
      const roads = districtRoads(withSpur)
      expect(roads, 'branch and spur').to.have.length(2)

      // The two SMALLEST front the spur; the three largest front the branch.
      const onSpur = field.filter(
        (p) => frontingRoad(withSpur, slots.get(p.id)!).bearingDeg === 60
      )
      expect(
        onSpur.map((p) => p.radiusM).sort((a, b) => a - b),
        'the small stuff goes round the corner'
      ).to.deep.equal([2, 3])

      // And they are still clear of everything, which is the thing that breaks
      // when a spur leaves its branch too near the terminus cluster.
      expect(tightestGap(withSpur, field)).to.be.greaterThan(DISTRICT_GAP_M)
    })

    it('stands every plot the same setback off the street it fronts', () => {
      // The one number that makes the whole base read as surveyed: every asset
      // on the base ends up with an identical strip of clear regolith at its
      // edge, whichever tier of road it happens to front.
      //
      // Two cases, because a dead end has two kinds of lot. A plot BESIDE the
      // road clears the road's half-width plus the setback, laterally. The plot
      // at the HEAD of it stands on the centreline and clears the tail, the
      // turning circle and the setback, longitudinally. Both hold EXACTLY, for
      // every lot — which is what a plan of straight roads buys: on the
      // concentric plan the setback off main street was measured radially and
      // the branch setback could only ever be an arc-versus-tangent
      // approximation.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        if (plan.front) continue
        const slots = districtSlots(plan, field)
        for (const plot of field) {
          const { alongM, acrossM } = onItsRoad(plan, slots.get(plot.id)!)
          const head = Math.abs(acrossM) < 1e-9
          if (head) {
            expect(
              alongM,
              `${category}/${plot.id} off the head of its road`
            ).to.be.closeTo(
              BRANCH_TAIL_M + ROAD_HALF_M + SETBACK_M + plot.radiusM,
              1e-9
            )
          } else {
            expect(
              Math.abs(acrossM),
              `${category}/${plot.id} off its road`
            ).to.be.closeTo(ROAD_HALF_M + SETBACK_M + plot.radiusM, 1e-9)
            // Beside the approach, never out past the dead end — that is the
            // head lot's ground and the turning circle's.
            expect(
              alongM,
              `${category}/${plot.id} is back down the approach`
            ).to.be.at.most(1e-9)
          }
        }
        // Exactly one lot per road gets the head, which is what makes a branch
        // read as a road TO somewhere rather than a road past some things.
        const roads = districtRoads(plan)
        for (const road of roads) {
          const heads = field.filter((plot) => {
            const here = onItsRoad(plan, slots.get(plot.id)!)
            return (
              Math.abs(here.acrossM) < 1e-9 &&
              frontingRoad(plan, slots.get(plot.id)!).bearingDeg ===
                road.bearingDeg
            )
          })
          expect(
            heads.length,
            `${category} head lots on its ${road.rank === RANK_LANE ? 'spur' : 'branch'}`
          ).to.equal(1)
        }
      }
    })

    it('is deterministic — the same field lays out identically', () => {
      const field = plots(9.5, 9.5, 9.5)
      const a = districtSlots(terminus(), field)
      const b = districtSlots(terminus(), field)
      for (const p of field) expect(a.get(p.id)).to.deep.equal(b.get(p.id))
    })

    it('does not depend on the order the field arrives in', () => {
      // Rosters are sorted by market odds upstream, which changes whenever the
      // odds do. The ground must not move when the leaderboard does.
      const field = plots(11, 4, 11)
      const forward = districtSlots(terminus(), field)
      const reversed = districtSlots(terminus(), [...field].reverse())
      for (const p of field) {
        expect(forward.get(p.id)).to.deep.equal(reversed.get(p.id))
      }
    })

    it('aligns each plot to its street rather than spinning it round', () => {
      const slots = districtSlots(terminus({ turn: 22 }), plots(6, 6, 6, 6))
      for (const [, slot] of slots) {
        // Buildings on a street read as aligned to it. The jitter only exists so
        // four identical relay terminals aren't four copies of one render.
        expect(Math.abs(slot.turn - 22)).to.be.lessThan(8)
      }
    })

    it('flanks the haul road with the landing ground rather than ending a road on it', () => {
      const plan = BASE_PLAN.lander!
      const field = [...ROSTERS.lander].sort((a, b) => b.radiusM - a.radiusM)
      const slots = districtSlots(plan, field)
      // Half the field each side of the road, which carries straight on between them to
      // the crewed pads. A landing ground is the last thing to put at the end of a
      // cul-de-sac.
      const sides = field.map((p) =>
        Math.sign(onItsRoad(plan, slots.get(p.id)!).acrossM)
      )
      expect(sides.reduce((sum, side) => sum + side, 0), 'as many one side as the other').to.equal(
        field.length % 2
      )
      expect(plan.branch, 'no road of its own').to.equal(undefined)
    })
  })

  describe('the colony', () => {
    it('gives every race in the plan a district', () => {
      for (const [category] of races) {
        expect(BASE_PLAN[category], category).to.exist
      }
    })

    it('stands every zoned district on a city block of its own', () => {
      // The change the whole relayout is: a district's ground is a BLOCK, four
      // streets round it, rather than the end of a road. Asserted as an
      // identity rather than against expected coordinates, because the identity
      // is what has to hold: the district's centre is its block's centre, so a
      // district cannot drift off the block its streets were laid round.
      const onBlocks = races.filter(([c]) => !!BASE_PLAN[c]!.cityBlock)
      expect(onBlocks.length, 'districts on blocks').to.be.at.least(6)
      const seen = new Set<CityBlock>()
      for (const [category] of onBlocks) {
        const plan = BASE_PLAN[category]!
        const b = plan.cityBlock!
        expect(seen.has(b), `${category} shares its block`).to.equal(false)
        seen.add(b)
        const centre = at(
          (b.alongM[0] + b.alongM[1]) / 2,
          (b.acrossM[0] + b.acrossM[1]) / 2
        )
        expect(plan.east, `${category} east`).to.be.closeTo(centre.east, 1e-9)
        expect(plan.north, `${category} north`).to.be.closeTo(centre.north, 1e-9)
        // Every edge of every block is on a grid line.
        for (const along of b.alongM) {
          expect(
            (along - TOWN_START_ALONG_M) % GRID_PITCH_M,
            `${category} block edge at along ${along}`
          ).to.equal(0)
        }
        for (const across of b.acrossM) {
          expect(across % GRID_PITCH_M, `${category} block edge at across ${across}`).to.equal(0)
        }
      }
      // Three stay off the grid. The landers flank the haul road, and the reactors and
      // the launcher's breach works each stand at the end of a road of their own.
      expect(spineCoords(BASE_PLAN.lander!).acrossM, 'the landers flank').to.be.closeTo(
        0,
        1e-9
      )
      expect(BASE_PLAN.power!.branch, 'the reactors have a track').to.exist
      expect(BASE_PLAN.mass_driver!.branch, 'the launcher has a drive').to.exist
    })

    it('packs the town tight, with no empty cell and no block on top of another', () => {
      // The complaint the grid's second pass answered: blocks sized for the
      // largest race stood mostly empty, with open regolith between the
      // clusters. So every block, the solar farm's included, together has to
      // cover the town's bounding rectangle EXACTLY — no two overlapping and no
      // cell left over.
      const blocks = Object.values(CITY_BLOCKS)
      const area = (b: CityBlock) =>
        (b.alongM[1] - b.alongM[0]) * (b.acrossM[1] - b.acrossM[0])
      const a0 = Math.min(...blocks.map((b) => b.alongM[0]))
      const a1 = Math.max(...blocks.map((b) => b.alongM[1]))
      const c0 = Math.min(...blocks.map((b) => b.acrossM[0]))
      const c1 = Math.max(...blocks.map((b) => b.acrossM[1]))
      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          const [p, q] = [blocks[i], blocks[j]]
          const overlapA = Math.min(p.alongM[1], q.alongM[1]) - Math.max(p.alongM[0], q.alongM[0])
          const overlapC =
            Math.min(p.acrossM[1], q.acrossM[1]) - Math.max(p.acrossM[0], q.acrossM[0])
          expect(overlapA > 0 && overlapC > 0, `blocks ${i} and ${j} overlap`).to.equal(false)
        }
      }
      expect(
        blocks.reduce((sum, b) => sum + area(b), 0),
        'the blocks fill the town'
      ).to.equal((a1 - a0) * (c1 - c0))
      // A race gets more than one cell only when its lots do not fit in one.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        const b = plan.cityBlock
        if (!b || area(b) === GRID_PITCH_M ** 2) continue
        const oneCell = {
          ...plan,
          cityBlock: {
            alongM: [b.alongM[0], b.alongM[0] + GRID_PITCH_M],
            acrossM: [b.acrossM[0], b.acrossM[0] + GRID_PITCH_M],
          } as CityBlock,
        }
        const slots = districtSlots(oneCell, field)
        const fits =
          tightestGap(oneCell, field) >= DISTRICT_GAP_M &&
          field.every(
            (plot) =>
              Math.abs(
                Math.abs(frontingRoad(oneCell, slots.get(plot.id)!).acrossM) -
                  (ROAD_HALF_M + SETBACK_M + plot.radiusM)
              ) < 1e-6
          )
        expect(fits, `${category} would fit in one cell`).to.equal(false)
      }
    })

    it('lays the town out as a grid rather than down one road', () => {
      // The layout's defect before this rework was not a broken invariant. Every
      // check in this file passed on a single spine with a branch out to each
      // district, and it read as a fishbone. So the shape is asserted, because
      // nothing else here would notice it going away.
      const axis = (deg: number) => ((deg % 180) + 180) % 180
      const bearingOf = (st: (typeof BASE_STREETS)[number]) => {
        const [a, b] = st.points
        return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      }
      // 1. Two axes, square to each other, and nothing else. The one road off them is
      //    the reactors' track, which leaves town and goes where the ground lets it.
      for (const street of BASE_STREETS) {
        if (street.serves?.includes('power')) continue
        const off = axis(bearingOf(street))
        const onAvenue = Math.abs(off - axis(SPINE_BEARING_DEG)) < 1e-6
        const onCross = Math.abs(off - axis(CROSS_STREET_BEARING_DEG)) < 1e-6
        expect(onAvenue || onCross, `a road at ${off.toFixed(1)} deg`).to.equal(true)
      }
      // 2. Avenues parallel to Main Avenue on BOTH sides of it, and blocks on
      //    both sides too, so the town has depth from any angle.
      const avenues = BASE_STREETS.filter((st) => st.rank === RANK_AVENUE)
      const sides = avenues.map((st) =>
        Math.sign(spineCoords({ east: st.points[0][0], north: st.points[0][1] }).acrossM)
      )
      expect(sides, 'an avenue either side of Main').to.have.members([1, -1])
      const blockSides = new Set(
        races
          .map(([c]) => BASE_PLAN[c]!.cityBlock)
          .filter((b): b is CityBlock => !!b)
          .map((b) => Math.sign(b.acrossM[0] + b.acrossM[1]))
      )
      expect([...blockSides].sort(), 'blocks either side of Main').to.deep.equal([-1, 1])
      // 3. A regular rhythm of cross streets: every one on a line of the grid.
      //    A street off the grid would read as a road that happened, not a
      //    town that was planned.
      for (const a of CROSS_STREET_ALONG_M) {
        expect((a - TOWN_START_ALONG_M) % GRID_PITCH_M, `cross street at ${a}`).to.equal(0)
      }
      expect(
        BASE_STREETS.filter(
          (st) =>
            st.rank === RANK_STREET &&
            !['mass_driver', 'power', 'lander'].some((c) => st.serves?.includes(c as ProjectType))
        ),
        'a cross street at every grid line'
      ).to.have.length(CROSS_STREET_ALONG_M.length)
    })

    it('stands every block lot inside its block, a setback off the street it fronts', () => {
      // The one number that makes the whole base read as surveyed, held for the
      // block districts the way the terminus test above holds it for a road's
      // dead end: every lot's edge is EXACTLY a setback off the nearest of its
      // block's four streets, and no part of it is outside the block.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        if (!plan.cityBlock) continue
        const ground = blockGround(plan.cityBlock)
        const slots = districtSlots(plan, field)
        for (const plot of field) {
          const slot = slots.get(plot.id)!
          const road = frontingRoad(plan, slot)
          expect(
            Math.abs(road.acrossM),
            `${category}/${plot.id} off the street it fronts`
          ).to.be.closeTo(ROAD_HALF_M + SETBACK_M + plot.radiusM, 1e-6)
          expect(
            zoneGapM(ground, slot.east, slot.north) + plot.radiusM,
            `${category}/${plot.id} inside its block`
          ).to.be.at.most(1e-6)
          // And the street it fronts is one of the block's own grid axes.
          expect(
            [SPINE_BEARING_DEG, CROSS_STREET_BEARING_DEG],
            `${category}/${plot.id} fronts a grid street`
          ).to.include(road.bearingDeg)
        }
      }
    })

    it('runs every street the full length of the blocks on it', () => {
      // A block side with lots on it and no pavement beside them is a block
      // with no address. The streets are derived from the blocks, so this is
      // the check that the derivation reaches every corner.
      for (const [category] of races) {
        const b = BASE_PLAN[category]!.cityBlock
        if (!b) continue
        const corners = [
          [b.alongM[0], b.acrossM[0]],
          [b.alongM[0], b.acrossM[1]],
          [b.alongM[1], b.acrossM[0]],
          [b.alongM[1], b.acrossM[1]],
        ]
        for (const [a, c] of corners) {
          const p = at(a, c)
          expect(
            distToRoadM(p.east, p.north),
            `${category} block corner at along ${a}, across ${c}`
          ).to.be.closeTo(0, 1e-6)
          // And past the corner along each street, so the junction is a real
          // crossing and not two roads meeting at their tips.
          for (const [da, dc] of [
            [Math.sign(a - (b.alongM[0] + b.alongM[1]) / 2) * -10, 0],
            [0, Math.sign(c - (b.acrossM[0] + b.acrossM[1]) / 2) * -10],
          ]) {
            const q = at(a + da, c + dc)
            expect(
              distToRoadM(q.east, q.north),
              `${category} block side has a street up to its corner at along ${a}, across ${c}`
            ).to.be.closeTo(0, 1e-6)
          }
        }
      }
    })

    it('keeps every crossing inside the length of the spine', () => {
      // A branch that leaves the spine past the end of it is a branch with no
      // road behind it. Measured at the CROSSING rather than at the district,
      // because the district is deliberately off the spine and its own distance
      // along says nothing about whether the through road reaches its turning.
      for (const [category] of races) {
        const alongM = districtAlongM(BASE_PLAN[category]!)
        expect(alongM, `${category} crosses off the southwest end`).to.be.greaterThan(
          SPINE_START_M
        )
        expect(alongM, `${category} crosses off the northeast end`).to.be.lessThan(
          SPINE_END_M
        )
      }
    })

    it('clears each district of every other, in the plan and not just up the street', () => {
      // Measured against the ground each district actually keeps rather than
      // centre to centre: a block district's ground is a rectangle, and the
      // circle round its centre that would contain it claims the streets and
      // half the neighbouring blocks. So every lot of every district has to
      // stand at least the district gap outside every OTHER district's ground.
      for (const [a] of races) {
        const ground = districtGround(BASE_PLAN[a]!)
        for (const [b, field] of races) {
          if (a === b) continue
          const slots = districtSlots(BASE_PLAN[b]!, field)
          for (const plot of field) {
            const slot = slots.get(plot.id)!
            const gap = Math.min(
              ...ground.map((z) => zoneGapM(z, slot.east, slot.north))
            )
            expect(gap - plot.radiusM, `${b}/${plot.id} to ${a}'s ground`).to.be.at.least(
              DISTRICT_GAP_M
            )
          }
        }
      }
    })

    it('has nothing on the base standing inside anything else', () => {
      // Every plot in the colony against every other, rather than district
      // bounding radii against each other: the landing zone's radius is set by a
      // 62 m apron off one side of its road, so a circle round the district would
      // fail this while the ground stays perfectly clear.
      const placed = races.flatMap(([category, field]) => {
        const slots = districtSlots(BASE_PLAN[category]!, field)
        return field.map((plot) => ({
          id: `${category}/${plot.id}`,
          slot: slots.get(plot.id)!,
          r: plot.radiusM,
        }))
      })
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]
          const b = placed[j]
          const gap =
            Math.hypot(a.slot.east - b.slot.east, a.slot.north - b.slot.north) -
            a.r -
            b.r
          // A 'lot' district's two neighbours are packed to EXACTLY the gap
          // (see the `lot` case in districtSlots — nothing in BASE_PLAN uses
          // it today, but the mechanism is still exact), so this is a
          // floating-point tie rather than real slack there — allow the
          // same 1e-6 the rest of this file uses for exact geometric
          // identities.
          expect(gap, `${a.id} vs ${b.id}`).to.be.at.least(DISTRICT_GAP_M - 1e-6)
        }
      }
    })

    it('gives the habitat race a quiet address rather than the main road', () => {
      // The habitat race has been moved several times, away from the same
      // mistake each time: a plaza of its own, then a lot ON the through road,
      // both of which put the crew's front door on the road every hauler,
      // propellant tank and paving machine on the base uses.
      //
      // On the grid it is a block in the north row that faces North Avenue
      // first, so its headline hardware fronts the back street.
      const habitat = BASE_PLAN.habitat!
      expect(habitat.cityBlock, 'the habitat race has a block').to.exist
      expect(habitat.faces?.[0], 'faces the back street first').to.equal('northwest')
      expect(
        habitat.cityBlock!.acrossM[1],
        'its block backs onto North Avenue'
      ).to.equal(NORTH_AVENUE_ACROSS_M)

      // Artemis Base Camp, the largest program in the race, fronts North
      // Avenue rather than Main Avenue.
      const field = ROSTERS.habitat
      const slots = districtSlots(habitat, field)
      const largest = [...field].sort((a, b) => b.radiusM - a.radiusM)[0]
      const where = spineCoords(slots.get(largest.id)!)
      expect(
        NORTH_AVENUE_ACROSS_M - where.acrossM,
        'the headline lot fronts North Avenue'
      ).to.be.closeTo(ROAD_HALF_M + SETBACK_M + largest.radiusM, 1e-6)

    })

    it('leaves every plot clear of every road, not just its own two', () => {
      // The check that used to be "clear of the perimeter road", and it is
      // strictly stronger: a lot is measured against the whole network, so a
      // district moved next to a neighbour's branch is caught too. The old plan
      // could not ask this — main street was a spline that bulged inside its own
      // circle, so the distance to it was only ever approximate.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        const slots = districtSlots(plan, field)
        for (const plot of field) {
          const slot = slots.get(plot.id)!
          expect(
            distToRoadM(slot.east, slot.north) - plot.radiusM,
            `${category}/${plot.id} off the nearest road`
          ).to.be.at.least(ROAD_HALF_M + SETBACK_M - 1e-9)
        }
      }
    })

    it('runs every road long enough to reach the lots on it', () => {
      // Branch lengths are hand-set and the rosters are not, so this keeps them
      // honest. A road shorter than the cluster it serves leaves its back lots
      // standing on open regolith with no pavement beside them.
      //
      // Only a lower bound, unlike the `reach` check this replaces, and that is
      // the point rather than a weakening: a branch's length is now chosen for
      // WHERE the district should stand, a kilometer out for the reactors, and not for
      // how much hardware happens to be parked at the end of it.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        if (!plan.branch) continue
        expect(
          plan.branch.lengthM,
          `${category} branch reaches its own lots`
        ).to.be.at.least(districtNeed(category, field).behind)
      }
    })

    it('keeps every district keep-out tight around its own real ground', () => {
      // `block` is what holds base-wide filler off a district (see
      // withinDistrictGround), it is hand-set, and the rosters that decide what
      // it has to cover are not. So it is solved for here and checked from both
      // sides: too small and the boulder field spawns rock inside somebody's
      // reactor, too large and a district sterilises a stretch of open ground it
      // never uses.
      //
      // Only for the districts off the grid. A block district's keep-out is its
      // block, inset to the setback line, and the block test above already
      // holds every lot inside it — there is nothing hand-set left to solve.
      //
      // Solved rather than derived because `block` is BOTH the half-width of the
      // keep-out capsules and how far past each dead end they run (see
      // districtGround), so what it needs is not a closed form — enlarging it
      // lengthens the capsule as well as widening it.
      const contains = (
        plan: SitePlan,
        standing: { east: number; north: number; radiusM: number }[],
        block: number
      ) =>
        districtGround({ ...plan, block }).length > 0 &&
        standing.every((lot) =>
          districtGround({ ...plan, block }).some(
            (z) => zoneGapM(z, lot.east, lot.north) + lot.radiusM <= 0
          )
        )

      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        if (plan.cityBlock) continue
        const slots = districtSlots(plan, field)
        // Everything that stands on this district's ground, which is now its
        // competitors and only its competitors.
        const standing = field.map((plot) => ({
          ...slots.get(plot.id)!,
          radiusM: plot.radiusM,
        }))

        expect(
          contains(plan, standing, plan.block!),
          `${category} keep-out covers everything standing on it`
        ).to.equal(true)

        let least = plan.block!
        while (least > 1 && contains(plan, standing, least - 0.5)) least -= 0.5
        expect(
          plan.block! - least,
          `${category} keep-out is ${plan.block! - least} m larger than it needs`
        ).to.be.lessThan(8)
      }
    })

    it('holds base-wide filler off every plot on the base', () => {
      // The point of the keep-out, asserted from the outside in: the boulder
      // field and the street furniture only ever ask withinDistrictGround, so
      // whatever it says is clear had better actually be clear.
      for (const [category, field] of races) {
        const plan = BASE_PLAN[category]!
        const slots = districtSlots(plan, field)
        for (const plot of field) {
          const slot = slots.get(plot.id)!
          expect(
            withinDistrictGround(slot.east, slot.north, 0),
            `${category}/${plot.id} is district ground`
          ).to.equal(true)
        }
      }
    })

    it('shuttles the patrol along the spine and back', () => {
      for (const [category, run] of Object.entries(PATROL)) {
        expect(
          SEED_ATLAS.sharedGoals.some((g) => g.id === category),
          `${category} is a race`
        ).to.equal(true)
        const lap = shuttleLapM(run!)
        // The run stays on the road, short of both ends by a turning circle.
        expect(run!.fromAlongM, `${category} start`).to.be.greaterThan(
          SPINE_START_M
        )
        expect(run!.toAlongM, `${category} end`).to.be.lessThan(SPINE_END_M)

        // Sampled right round one lap: never off the pavement, and never off
        // the ends of the run. This is what the rigid rotation used to give for
        // free — a lap of a circle cannot leave the circle — and what a triangle
        // wave along a line has to be checked for instead.
        let sawOutbound = false
        let sawReturn = false
        let minAlong = Infinity
        let maxAlong = -Infinity
        for (let d = 0; d < lap; d += 3) {
          const p = shuttleAt(run!, d)
          const here = spineCoords(p)
          expect(
            Math.abs(here.acrossM),
            `${category} wanders off the lane at ${d} m`
          ).to.be.closeTo(run!.acrossM, 1e-9)
          expect(
            distToRoadM(p.east, p.north),
            `${category} leaves the road at ${d} m`
          ).to.be.lessThan(ROAD_HALF_M)
          minAlong = Math.min(minAlong, here.alongM)
          maxAlong = Math.max(maxAlong, here.alongM)
          if (p.outbound) sawOutbound = true
          else sawReturn = true
        }
        // Out and BACK: a fleet that only ever drove one way would have to
        // teleport home, and half of it would be doing so at any moment.
        expect(sawOutbound, `${category} drives out`).to.equal(true)
        expect(sawReturn, `${category} drives back`).to.equal(true)
        // And it covers the whole street rather than a stretch of it, which is
        // the only reason the traffic reads as belonging to the settlement
        // rather than to the depot.
        expect(minAlong, `${category} covers the southwest end`).to.be.lessThan(
          run!.fromAlongM + 4
        )
        expect(maxAlong, `${category} covers the northeast end`).to.be.greaterThan(
          run!.toAlongM - 4
        )
        // Closes exactly: one lap returns a vehicle to where it started, so the
        // fleet's spacing holds however long it runs.
        const start = shuttleAt(run!, 0)
        const round = shuttleAt(run!, lap)
        expect(round.east, `${category} lap closes`).to.be.closeTo(start.east, 1e-9)
        expect(round.north, `${category} lap closes`).to.be.closeTo(start.north, 1e-9)
      }
    })

    it('stands every lander and every reactor a kilometer from the crew', () => {
      // NASA's Moon Base plan (Volume 02, December 2026, p. 12) draws landers more than a
      // kilometer from the habitats and a kilometer of safety radius round fission power.
      // Measured edge to edge, machine by machine, so a district can't pass by its middle.
      const lots = (category: ProjectType) => {
        const slots = districtSlots(BASE_PLAN[category]!, ROSTERS[category])
        return ROSTERS[category].map((p) => ({ ...slots.get(p.id)!, id: p.id, radiusM: p.radiusM }))
      }
      const hazards = [
        ...lots('lander'),
        ...lots('power'),
        ...CREWED_PADS.map((p) => ({ ...p, id: p.projectId, radiusM: CREWED_PAD_R_M })),
      ]
      for (const home of lots('habitat')) {
        for (const h of hazards) {
          const gap = Math.hypot(h.east - home.east, h.north - home.north) - h.radiusM - home.radiusM
          expect(gap, `${h.id} to ${home.id}`).to.be.at.least(OUTPOST_MIN_M)
        }
      }
      // And the launcher fires from the other end of town to the landers.
      for (const [category] of races) {
        if (category === 'lander' || category === 'mass_driver' || category === 'power') continue
        const along = districtAlongM(BASE_PLAN[category]!)
        expect(along, `the landers are past ${category}`).to.be.greaterThan(
          districtAlongM(BASE_PLAN.lander!)
        )
        expect(along, `the launcher is past ${category}`).to.be.lessThan(
          districtAlongM(BASE_PLAN.mass_driver!)
        )
      }
    })

    it('gives each crewed lander a pad of its own at the end of a drive', () => {
      // Metzger and Autry size a pad for a 40-tonne lander at 27 m of radius.
      expect(CREWED_PAD_R_M).to.be.at.least(27)
      for (const pad of CREWED_PADS) {
        const drive = BASE_STREETS.find(
          (st) =>
            st.rank === RANK_STREET &&
            Math.abs(spineCoords({ east: st.points[0][0], north: st.points[0][1] }).alongM - pad.alongM) < 1e-6
        )
        expect(drive, `${pad.projectId} has a drive`).to.exist
        const [e, n] = drive!.points[1]
        expect(
          Math.hypot(e - pad.east, n - pad.north),
          `${pad.projectId}'s drive ends at its edge`
        ).to.be.closeTo(CREWED_PAD_R_M, 1e-6)
        expect(pad.alongM, 'the haul road reaches it').to.be.greaterThan(SPINE_START_M)
        for (const plan of [...Object.values(BASE_PLAN), ...Object.values(RACE_PLAN)]) {
          for (const z of districtGround(plan!)) {
            // The two pads are the crewed race's own ground, which its plan only marks.
            if (plan === RACE_PLAN['shared-crewed-lander']) continue
            expect(
              zoneGapM(z, pad.east, pad.north) - CREWED_PAD_R_M,
              `${pad.projectId}'s pad is clear`
            ).to.be.greaterThan(DISTRICT_GAP_M)
          }
        }
        for (const other of CREWED_PADS) {
          if (other === pad) continue
          expect(
            Math.hypot(pad.east - other.east, pad.north - other.north),
            'the pads stand well apart'
          ).to.be.greaterThan(4 * CREWED_PAD_R_M)
        }
        expect(
          withinDistrictGround(pad.east, pad.north, 0),
          'filler keeps off the pad'
        ).to.equal(true)
      }
    })

    it('keeps street lighting, cargo and crews to the town', () => {
      for (const [category] of races) {
        const { east, north } = BASE_PLAN[category]!
        const outpost = category === 'lander' || category === 'power'
        expect(inTown(east, north), category).to.equal(!outpost)
      }
      for (const pad of CREWED_PADS) expect(inTown(pad.east, pad.north)).to.equal(false)
    })
  })

  describe('the solar masts', () => {
    // The town's own power, and the one installation that belongs to no race. Its geometry
    // is an argument about where the sun is, which a screenshot cannot check.
    const where = (a: (typeof SOLAR_ARRAYS)[number]) => `mast ${solarArrayKey(a)}`
    const widthM = 2 * SOLAR_BLANKET_W_M + SOLAR_GAP_M

    it('gives every mast a unique render key across fields', () => {
      const keys = SOLAR_ARRAYS.map(solarArrayKey)
      expect(new Set(keys).size).to.equal(keys.length)
    })

    it('holds the blankets ten meters clear of the ground, as NASA asks', () => {
      expect(SOLAR_BOTTOM_M).to.be.at.least(10)
    })

    it('stands every mast in town, on ground nothing else has a claim on', () => {
      expect(SOLAR_ARRAYS.length, 'the masts exist').to.be.greaterThan(8)
      for (const a of SOLAR_ARRAYS) {
        expect(inTown(a.east, a.north), `${where(a)} in town`).to.equal(true)
        expect(
          distToRoadM(a.east, a.north),
          `${where(a)} clear of the pavement`
        ).to.be.at.least(ROAD_HALF_M + SOLAR_ARRAY_R_M)
        for (const category of Object.keys(BASE_PLAN) as ProjectType[]) {
          expect(
            onDistrictGround(category, a.east, a.north, SOLAR_ARRAY_R_M),
            `${where(a)} on the ${category} district's ground`
          ).to.equal(false)
        }
      }
    })

    it('never stands one mast in another one shadow', () => {
      // Under the sun the base is drawn under, and across both fields: a field shadowing
      // the other is the easier mistake to make.
      expect(SOLAR_PITCH_M).to.be.greaterThan(SOLAR_SHADOW_PITCH_M)
      const [se, sn] = dirFor(SUN_LOCAL_BEARING_DEG)
      for (const p of SOLAR_ARRAYS) {
        for (const q of SOLAR_ARRAYS) {
          if (p === q) continue
          const de = q.east - p.east
          const dn = q.north - p.north
          // Only a pair in line with the sun can shade each other at all.
          if (Math.abs(-de * sn + dn * se) >= widthM) continue
          expect(Math.abs(de * se + dn * sn), `${where(p)} shades ${where(q)}`).to.be.greaterThan(
            SOLAR_SHADOW_PITCH_M
          )
        }
      }
    })

    it('splits the power between two fields, each off a road', () => {
      const fields = new Set(SOLAR_ARRAYS.map((a) => a.field))
      expect(fields.size, 'losing one field does not lose both').to.be.greaterThan(1)
      for (const f of fields) {
        const nearest = Math.min(
          ...SOLAR_ARRAYS.filter((a) => a.field === f).map((a) => distToRoadM(a.east, a.north))
        )
        expect(nearest, `field ${f} is reachable`).to.be.lessThan(60)
      }
    })

    it('holds the base-wide filler off the masts but not off the ground between them', () => {
      expect(SOLAR_FARM_ZONES, 'a zone a mast').to.have.length(SOLAR_ARRAYS.length)
      for (const a of SOLAR_ARRAYS) {
        expect(withinDistrictGround(a.east, a.north, 0), where(a)).to.equal(true)
      }
      const [p, q] = SOLAR_ARRAYS
      const mid = { east: (p.east + q.east) / 2, north: (p.north + q.north) / 2 }
      expect(
        SOLAR_FARM_ZONES.some((z) => zoneGapM(z, mid.east, mid.north) <= 0),
        'the masts claim the ground between them'
      ).to.equal(false)
    })
  })

  describe('the street network', () => {
    const spine = BASE_STREETS.find((st) => st.rank === RANK_MAIN)!
    const branches = BASE_STREETS.filter((st) => st.rank === RANK_STREET)
    // A spur is a lane off a district's own drive; a lane inside the grid
    // runs between two blocks of one column.
    const spurs = BASE_STREETS.filter(
      (st) => st.rank === RANK_LANE && !!BASE_PLAN[st.serves![0]]!.branch
    )
    const lanes = BASE_STREETS.filter(
      (st) => st.rank === RANK_LANE && !BASE_PLAN[st.serves![0]]!.branch
    )

    it('lays one spine, straight, on the bearing the ground chose', () => {
      // Every road on this plan is described by its two endpoints and nothing
      // in between, which is the whole reason a distance to a road is now exact
      // (see distToRoadM). A waypoint off the line would silently reintroduce
      // the spline bulge the concentric plan had.
      expect(
        BASE_STREETS.filter((st) => st.rank === RANK_MAIN),
        'exactly one spine'
      ).to.have.length(1)
      expect(spine.serves, 'the spine serves no one district').to.be.undefined
      expect(spine.points, 'the spine is two waypoints').to.have.length(2)
      for (const pt of spine.points) {
        expect(
          spineCoords({ east: pt[0], north: pt[1] }).acrossM,
          'the spine is straight'
        ).to.be.closeTo(0, 1e-9)
      }
      // Runs the full declared extent, and nothing is closed: there is no ring
      // road on this plan, and the windrow logic in BaseRoads keys off `closed`.
      const ends = spine.points
        .map((pt) => spineCoords({ east: pt[0], north: pt[1] }).alongM)
        .sort((a, b) => a - b)
      expect(ends[0]).to.be.closeTo(SPINE_START_M, 1e-9)
      expect(ends[1]).to.be.closeTo(SPINE_END_M, 1e-9)
      for (const street of BASE_STREETS) {
        expect(street.closed, 'no road on this plan is a loop').to.not.equal(true)
      }
    })

    it('runs one straight branch from the spine out to each district', () => {
      // A T, not a crossing. Every branch STARTS on the spine and runs away from
      // it to the district at its far end, where it used to straddle the spine
      // and carry on out the other side. junctions.ts depends on this shape (see
      // its note on why crossings are found by distance minimum), and so does
      // every setback assertion above.
      for (const [category] of races) {
        const plan = BASE_PLAN[category]!
        // The landing ground flanks the spine instead (see its own test above).
        if (!plan.branch) continue
        const street = branches.find((st) => st.serves?.includes(category))
        expect(street, `${category} branch`).to.exist
        const pts = street!.points
        expect(pts, `${category} branch is two waypoints`).to.have.length(2)

        // It begins ON the spine, at its own crossing.
        const start = spineCoords({ east: pts[0][0], north: pts[0][1] })
        expect(start.acrossM, `${category} branch starts on the spine`).to.be.closeTo(
          0,
          1e-9
        )
        expect(start.alongM, `${category} branch starts at its crossing`).to.be.closeTo(
          districtAlongM(plan),
          1e-9
        )

        // It runs on its declared bearing, and ends a turning circle past the
        // district — the whole road on one side of the spine.
        const [de, dn] = dirFor(plan.branch.bearingDeg)
        const want = plan.branch.lengthM + BRANCH_TAIL_M
        expect(pts[1][0], `${category} branch end east`).to.be.closeTo(
          pts[0][0] + de * want,
          1e-9
        )
        expect(pts[1][1], `${category} branch end north`).to.be.closeTo(
          pts[0][1] + dn * want,
          1e-9
        )

        // Nothing on the far side of the spine: a branch that overshot back
        // across the through road would be a crossing again, and would put
        // pavement on ground no lot of this district uses.
        const end = spineCoords({ east: pts[1][0], north: pts[1][1] })
        expect(
          Math.sign(end.acrossM),
          `${category} branch stays on one side of the spine`
        ).to.equal(Math.sign(spineCoords(plan).acrossM))
      }
    })

    it('hangs every spur off the branch it belongs to', () => {
      // A spur is the third tier, and the thing that makes it a tier rather than
      // a second branch is that it leaves its PARENT rather than the spine. If
      // one ever started on the spine it would be a branch with a district's name
      // on it and no district at the end.
      for (const street of spurs) {
        const category = street.serves![0]
        const plan = BASE_PLAN[category]!
        const spur = plan.branch!.spur!
        expect(spur, `${category} spur`).to.exist

        const from = { east: street.points[0][0], north: street.points[0][1] }
        // On its parent branch, `atM` out from the crossing — and that is
        // strictly inside the branch, not at either end of it.
        const crossing = at(plan.alongM)
        const [de, dn] = dirFor(plan.branch!.bearingDeg)
        expect(from.east, `${category} spur leaves its branch`).to.be.closeTo(
          crossing.east + de * spur.atM,
          1e-9
        )
        expect(from.north, `${category} spur leaves its branch`).to.be.closeTo(
          crossing.north + dn * spur.atM,
          1e-9
        )
        expect(spur.atM, `${category} spur leaves the spine itself`).to.be.greaterThan(
          ROAD_HALF_M
        )
        expect(
          spur.atM,
          `${category} spur leaves past the end of its branch`
        ).to.be.lessThan(plan.branch!.lengthM)

        // And it is the narrowest road serving that district, so the hierarchy
        // reads at a glance rather than only in the junction logic.
        const parent = branches.find((st) => st.serves?.includes(category))!
        expect(
          street.width ?? 1,
          `${category} spur is narrower than its branch`
        ).to.be.lessThan(parent.width ?? 1)
      }
    })

    it('lays no road the grid does not call for', () => {
      // Every road is Main Avenue, an outer avenue, a cross street at one of the
      // grid lines, a district's own drive or a crewed pad's. The rule exists because the
      // failure mode here is decorative roads, which read as tyre marks.
      const avenues = BASE_STREETS.filter((st) => st.rank === RANK_AVENUE)
      const drives = races.filter(([c]) => !!BASE_PLAN[c]!.branch)
      expect(avenues.length, 'an avenue either side of Main').to.equal(2)
      expect(branches.length, 'a cross street per grid line, and the drives').to.equal(
        CROSS_STREET_ALONG_M.length + drives.length + CREWED_PADS.length
      )
      expect(spurs.length, 'a spur per district that asks for one').to.equal(
        drives.filter(([c]) => !!BASE_PLAN[c]!.branch!.spur).length
      )
      // A lane ends on a cross street at both ends: it is the one street that
      // only exists because a block line runs between two blocks of a column.
      for (const lane of lanes) {
        for (const [e, n] of lane.points) {
          const { alongM } = spineCoords({ east: e, north: n })
          expect(CROSS_STREET_ALONG_M, 'a lane ends on a cross street').to.include(
            Math.round(alongM * 1e6) / 1e6
          )
        }
      }
      expect(BASE_STREETS.length, 'and nothing else').to.equal(
        1 + avenues.length + branches.length + spurs.length + lanes.length
      )
      // Every road but Main Avenue serves somebody, so it is graded only once
      // something stands on it (see roadPresence in BaseRoads).
      for (const street of [...avenues, ...branches, ...spurs, ...lanes]) {
        expect(street.serves, 'every road serves a district').to.not.be.empty
      }
      // And the hierarchy reads at a glance: Main Avenue and the avenues are
      // full width, the cross streets narrower, a drive narrower still.
      for (const st of avenues) expect(st.width ?? 1).to.equal(1)
      for (const st of [...branches, ...lanes]) expect(st.width ?? 1).to.be.lessThan(1)
    })

    it('walks every road as a straight run of its own length', () => {
      // ROAD_RUNS is what the base-wide filler places against (see
      // InterDistrictFiller), and it is derived from BASE_STREETS rather than
      // written out, so this is the check that the derivation holds: a run's
      // own `at()` has to agree with the street it came from at both ends.
      expect(ROAD_RUNS).to.have.length(BASE_STREETS.length)
      ROAD_RUNS.forEach((run, i) => {
        const pts = BASE_STREETS[i].points
        const start = run.at(0, 0)
        const end = run.at(run.lengthM, 0)
        expect(start.east, `run ${i} start`).to.be.closeTo(pts[0][0], 1e-6)
        expect(start.north, `run ${i} start`).to.be.closeTo(pts[0][1], 1e-6)
        expect(end.east, `run ${i} end`).to.be.closeTo(pts.at(-1)![0], 1e-6)
        expect(end.north, `run ${i} end`).to.be.closeTo(pts.at(-1)![1], 1e-6)
        // An offset is perpendicular to the run and exactly as far as asked, so
        // a light placed at ROAD_HALF_M + 1.4 really is that far off the
        // pavement. Checked against the run's OWN centreline rather than the
        // network: a spur's midpoint can legitimately be within a road's width
        // of its parent branch, so a point offset from there is not necessarily
        // clear of every road on the base.
        const mid = run.at(run.lengthM / 2, 0)
        const off = run.at(run.lengthM / 2, 9)
        expect(
          Math.hypot(off.east - mid.east, off.north - mid.north),
          `run ${i} offset distance`
        ).to.be.closeTo(9, 1e-9)
        const dot =
          (off.east - mid.east) * (end.east - start.east) +
          (off.north - mid.north) * (end.north - start.north)
        expect(dot, `run ${i} offset is perpendicular`).to.be.closeTo(0, 1e-6)
      })
    })

    it('runs the spine on the same line the guideway was levelled on', () => {
      // Two answers to the same question about the same ridge, and they agree: the
      // guideway needs level ground because fall is leg height, the avenue because a
      // road cannot dodge. Split them and the launcher stops reading as the street
      // continuing out of town.
      expect(SPINE_BEARING_DEG).to.equal(TRACK_HEADING_DEG)
    })
  })

  describe('the mass driver guideway', () => {
    // The launcher is the one asset the plot-packing math above cannot describe.
    // Every other check in this file models an installation as a DISC, which is
    // fair for a reactor and useless for a structure 600 m long and 6 m wide:
    // the disc containing it is 300 m across. So its lot holds the breach works
    // only, and the track is checked here as what it is — a corridor running out
    // of that lot across open ground. See lib/lunar-atlas/trackplan.

    const plan = BASE_PLAN.mass_driver!
    const slot = districtSlots(plan, ROSTERS.mass_driver).get(ROSTERS.mass_driver[0].id)!

    // Every point the guideway sweeps: both edges of the corridor and its
    // centreline, at 1 m stations. Sampling the centreline alone would miss a
    // corridor that straddles a road, which is the failure that matters.
    const corridor = () => {
      const rad = (TRACK_HEADING_DEG * Math.PI) / 180
      const ce = Math.cos(rad)
      const cn = Math.sin(rad)
      const pts: { d: number; east: number; north: number }[] = []
      for (let d = 0; d <= TRACK_LENGTH_M; d += 1) {
        for (const off of [-TRACK_CORRIDOR_HALF_M, 0, TRACK_CORRIDOR_HALF_M]) {
          pts.push({
            d,
            east: slot.east + ce * d - cn * off,
            north: slot.north + cn * d + ce * off,
          })
        }
      }
      return pts
    }

    it('runs the whole way without touching a road', () => {
      for (const p of corridor()) {
        expect(
          onRoad(p.east, p.north),
          `guideway on a road at ${p.d} m`
        ).to.equal(false)
      }
    })

    it('runs the whole way without crossing another district', () => {
      // Checked per district and with the launcher's OWN excluded, rather than
      // against the base as a whole after a few exempt stations. The breach
      // works stand on their own lot on purpose and the guideway leaves it up
      // the same street, so any "first N meters are exempt" figure is really a
      // restatement of the mass driver's own block — and would go stale the
      // moment that block changed.
      for (const p of corridor()) {
        for (const [category] of races) {
          if (category === 'mass_driver') continue
          expect(
            onDistrictGround(category, p.east, p.north, 10),
            `guideway over ${category} at ${p.d} m ` +
              `(east=${p.east.toFixed(1)}, north=${p.north.toFixed(1)})`
          ).to.equal(false)
        }
      }
    })

    it('runs the whole way without crossing a solar mast', () => {
      // A mast standing under the launcher's run would read, from most angles, as
      // simply part of the base.
      for (const p of corridor()) {
        for (const a of SOLAR_ARRAYS) {
          expect(
            Math.hypot(p.east - a.east, p.north - a.north),
            `guideway over mast ${solarArrayKey(a)} at ${p.d} m`
          ).to.be.greaterThan(SOLAR_ARRAY_R_M)
        }
      }
    })

    it('fires the guideway away from the base rather than over it', () => {
      // The launcher sits at the head of the spine and throws outward, which is
      // the point of putting it there. Asserted as "the far end is further up
      // the street than every district" rather than as a bearing, because it is
      // the ORDER on the street that makes it safe.
      const rad = (TRACK_HEADING_DEG * Math.PI) / 180
      const muzzle = {
        east: slot.east + Math.cos(rad) * TRACK_LENGTH_M,
        north: slot.north + Math.sin(rad) * TRACK_LENGTH_M,
      }
      const far = spineCoords(muzzle).alongM
      for (const [category] of races) {
        if (category === 'mass_driver') continue
        expect(
          far,
          `the guideway ends past ${category}`
        ).to.be.greaterThan(districtAlongM(BASE_PLAN[category]!))
      }
      expect(far, 'the guideway ends past the spine itself').to.be.greaterThan(
        SPINE_END_M
      )
    })

    it('stands its deck clear of the ground at every bent', () => {
      // The geometric contract the model relies on: whatever the ground does
      // under the run, the deck is level and no bent is shorter than the
      // clearance. Exercised with a fall profile at least as bad as the real
      // one — the flattest heading measures about 10.6 m over the run.
      const stations = trackBentStations()
      const fall = stations.map((d) => -(d / TRACK_LENGTH_M) * 14)
      const deck = trackDeckY(fall)
      const legs = trackLegHeights(fall)

      expect(legs.length, 'a leg height per bent').to.equal(stations.length)
      for (const [i, h] of legs.entries()) {
        expect(h, `bent ${i} clearance`).to.be.at.least(TRACK_DECK_CLEAR_M)
        // Level means level: every bent's foot plus its own height lands on the
        // one deck. This is what makes a trestle a trestle.
        expect(fall[i] + h, `bent ${i} reaches the deck`).to.be.closeTo(
          deck,
          1e-9
        )
      }
      // The tallest bent is the clearance plus the whole fall, and no more.
      expect(Math.max(...legs)).to.be.closeTo(TRACK_DECK_CLEAR_M + 14, 1e-9)
    })

    it('stands every bent on its feet rather than on its point', () => {
      // An A-frame, not a V. This is not a nicety about which way a shape looks:
      // the splay is the base width that resists the cross-track overturning
      // moment, and inverted it puts the whole trestle up on its points. It
      // shipped inverted once, from a lean angle whose sign was written by hand,
      // which is why bentLegs returns endpoints instead.
      for (const h of [TRACK_DECK_CLEAR_M, 9, 16, 40]) {
        const [left, right] = bentLegs(0, 0, h)
        const footSpan = Math.abs(right.foot[2] - left.foot[2])
        const headSpan = Math.abs(right.head[2] - left.head[2])
        expect(footSpan, `bent ${h} m: feet wider than head`).to.be.greaterThan(
          headSpan
        )
        // Symmetric about the centreline, and the right leg is the +z one.
        expect(left.foot[2]).to.be.closeTo(-right.foot[2], 1e-9)
        expect(right.foot[2]).to.be.greaterThan(0)
        // Splay grows with height — a taller bent needs a wider base, and a
        // fixed foot offset would make the tall far-end bents the slenderest.
        expect(footSpan - headSpan).to.be.closeTo(2 * TRACK_SPLAY * h, 1e-9)
        // Feet on the ground, heads at the cap.
        expect(left.foot[1]).to.equal(0)
        expect(right.head[1]).to.equal(h)
      }
    })

    it('keeps the breach works on a lot that fits the district', () => {
      // The lot is sized to the breach works, not to the track. If that ever
      // drifts back toward the model's own length, the crossing gets shoved out
      // and this district stops matching the street.
      expect(ROSTERS.mass_driver[0].radiusM).to.equal(BREACH_LOT_RADIUS_M)
      // A single competitor, so it takes the head of its own branch: on the
      // centreline, a turning circle and a setback past where the pavement ends.
      const here = onItsRoad(plan, slot)
      expect(here.acrossM, 'breach lot is on its branch centreline').to.be.closeTo(
        0,
        1e-9
      )
      expect(here.alongM, 'breach lot setback past the pavement').to.be.closeTo(
        BRANCH_TAIL_M + ROAD_HALF_M + SETBACK_M + BREACH_LOT_RADIUS_M,
        1e-9
      )
    })
  })

  describe('what a street is keyed by', () => {
    // BaseRoads grades a street only once a district on it has something
    // standing in it, and it looks that up by the street's `serves`
    // entry. So `serves` speaks in the plan's vocabulary — hardware types —
    // and every caller handing it a presence map has to translate into the
    // same vocabulary first.
    //
    // Keying that map by RACE id instead is the regression this pins. It is
    // silent: every lookup misses, every miss reads as zero presence, and the
    // entire road network vanishes down to bare Main Avenue with nothing logged.
    it('serves a district the plan actually zones', () => {
      for (const street of BASE_STREETS) {
        for (const site of street.serves ?? []) {
          expect(
            BASE_PLAN[site],
            `street serves ${site}, which the plan does not zone`
          ).to.not.equal(undefined)
        }
      }
    })

    it('names a district, never a race', () => {
      // A race id is a goal id (`shared-touchdown`) or a `type:` key, and
      // neither is a ProjectType. If one ever turns up here, some caller has
      // pushed race identity down into the plan and the roads will go dark.
      const served = BASE_STREETS.flatMap((s) => s.serves ?? [])
      expect(served.length, 'the plan has district streets at all').to.be.greaterThan(0)
      for (const site of served) {
        expect(site, 'a district key, not a goal id').to.not.match(/^shared-/)
        expect(site, 'a district key, not a type: race key').to.not.include(':')
      }
    })
  })
})

// The base is 1:1 except below DISPLAY_FLOOR_M, where hardware is drawn
// oversize so a 38 cm rover is not five pixels at street range (see the long
// note on DISPLAY_FLOOR_M in lib/lunar-atlas/display). That cheat is only
// acceptable while it stays confined, and these say what "confined" means.
describe('drawnSizeM — the one place the base is not true scale', () => {
  // True sizes for the First Tracks field, as its models give them.
  const SIZE_M: Record<string, number> = {
    'astrolab-flip': 2.32,
    'voyager-cuberover': 0.4,
    'lunar-outpost-mapp': 0.45,
    'ispace-tenacious': 0.54,
    'cmu-iris': 0.38,
  }
  const FIRST_TRACKS = ROSTERS.rover.map((p) => ({ ...p, sizeM: SIZE_M[p.id] }))

  it('leaves everything at or above the floor exactly as it is', () => {
    // Every size on the base at or above the floor, plus the floor itself —
    // the curve has to be continuous there or crossing it would pop.
    for (const m of [DISPLAY_FLOOR_M, 2.6, 3.5, 4.5, 8, 21.9, 38, 52]) {
      expect(drawnSizeM(m), `${m} m`).to.equal(m)
    }
  })

  // VIPER stands beside Blue Moon MK1, the lander that carries it, at a fixed offset
  // from a machine that is not itself enlarged.
  it('does not enlarge VIPER, which stands beside another machine', () => {
    expect(drawnSizeM(2.5)).to.equal(2.5)
  })

  it('keeps the field in size order rather than flattening it', () => {
    const drawn = FIRST_TRACKS.map((p) => drawnSizeM(p.sizeM))
    const bySizeAsc = [...FIRST_TRACKS].sort((a, b) => a.sizeM - b.sizeM)
    for (let i = 1; i < bySizeAsc.length; i++) {
      expect(
        drawnSizeM(bySizeAsc[i].sizeM),
        `${bySizeAsc[i].id} vs ${bySizeAsc[i - 1].id}`
      ).to.be.greaterThan(drawnSizeM(bySizeAsc[i - 1].sizeM))
    }
    // Compressed, but still visibly a spread — a clamp would have made this 1.
    const spread = Math.max(...drawn) / Math.min(...drawn)
    expect(spread).to.be.greaterThan(1.4)
    expect(spread).to.be.lessThan(2.5)
  })

  it('actually makes the small ones legible', () => {
    // At the ~81 m a district is framed from, on a 780 px pane at 42 deg,
    // five pixels was the complaint. Anything under ~10 px reads as absent.
    const px = (hM: number) =>
      (hM / (2 * Math.hypot(75, 30) * Math.tan((21 * Math.PI) / 180))) * 780
    for (const p of FIRST_TRACKS) {
      expect(px(drawnSizeM(p.sizeM)), p.id).to.be.greaterThan(10)
    }
    expect(px(0.38)).to.be.lessThan(6) // what Iris used to be
  })

  // The important one. Lots are packed by TRUE footprints, so the enlargement
  // is spending clearance the street plan left for real hardware. It is only
  // safe while it never becomes the thing that sets the tightest gap on the
  // base — the moment it does, a display choice is dictating the plan.
  it('never becomes the tightest clearance on the base', () => {
    const plan = BASE_PLAN.rover!
    const lots = FIRST_TRACKS.map((p) => ({ id: p.id, radiusM: p.radiusM }))
    const trueGap = tightestGap(plan, lots)

    // The packer must be given the TRUE footprints, because that is all it
    // ever sees in production — the enlargement is downstream of it. Handing
    // it the drawn radii instead would have it space the lots further apart
    // to suit them, which hides the entire risk this test exists to catch.
    const slots = districtSlots(plan, lots)
    const drawnR = new Map(
      FIRST_TRACKS.map((p) => [
        p.id,
        p.radiusM * (drawnSizeM(p.sizeM) / p.sizeM),
      ])
    )
    let drawnGap = Infinity
    for (let i = 0; i < FIRST_TRACKS.length; i++) {
      for (let j = i + 1; j < FIRST_TRACKS.length; j++) {
        const a = slots.get(FIRST_TRACKS[i].id)!
        const b = slots.get(FIRST_TRACKS[j].id)!
        drawnGap = Math.min(
          drawnGap,
          Math.hypot(a.east - b.east, a.north - b.north) -
            drawnR.get(FIRST_TRACKS[i].id)! -
            drawnR.get(FIRST_TRACKS[j].id)!
        )
      }
    }

    expect(drawnGap, 'drawn models overlap').to.be.greaterThan(0)
    // Enlarged rovers must stay looser than the gap the plan keeps between real lots.
    expect(drawnGap).to.be.greaterThan(DISTRICT_GAP_M)
    expect(trueGap).to.be.greaterThan(drawnGap)
  })
})
