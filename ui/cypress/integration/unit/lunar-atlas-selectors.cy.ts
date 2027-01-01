/**
 * Lunar Atlas selectors (headless, mocha + chai).
 *
 * Covers date parsing, timeline reveal/dim derivation (the core of the year
 * scrubber), dataset year range, filtering, and the Tableland index projection.
 * Also asserts the bundled seed dataset is internally consistent.
 */

import { expect } from 'chai'
import {
  PARTICIPATION_LABEL,
  TIME_STATUS_OPACITY,
  formatPlace,
  participationKind,
} from '../../../lib/lunar-atlas/display'
import { SEED_ATLAS } from '../../../lib/lunar-atlas/seed'
import {
  atlasYear,
  buildTechTrees,
  datasetYearRange,
  filterProjects,
  indexRowsFromDataset,
  isMoonMilestone,
  parseAtlasYear,
  projectDateRange,
  projectStateAtYear,
  raceArrivalYear,
  raceStandingForProject,
  settlementPresence,
  sharedGoalById,
  dimmedClickOpensSite,
  racesSharingDistrict,
  standIdsForRace,
  treeForProjectClick,
} from '../../../lib/lunar-atlas/selectors'
import type {
  Milestone,
  Project,
  SharedGoal,
} from '../../../lib/lunar-atlas/types'

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: 'p',
    orgId: 'org',
    name: 'P',
    type: 'lander',
    summary: '',
    locationPrecision: 'approximate',
    milestones: [],
    sharedGoalIds: [],
    sources: [],
    visibility: 'public',
    ...overrides,
  }
}

// A dated milestone. No `location`, so it counts as one at the Moon — the
// default the dataset relies on for landings and deliveries.
function ms(
  id: string,
  targetDate: string,
  status: Milestone['status']
): Milestone {
  return { id, title: id, targetDate, datePrecision: 'year', status, sources: [] }
}

// A capability race with a target window, entered by the project `ms` builds
// above. Only the window matters to the timeline.
function race(from: string, to: string): SharedGoal {
  return {
    id: 'race',
    title: 'race',
    description: '',
    projectIds: ['entrant'],
    category: 'lander',
    targetWindow: { from, to },
    sources: [],
  }
}

describe('lunar-atlas selectors', () => {
  describe('date parsing', () => {
    it('parses year, year-month, and full dates', () => {
      expect(atlasYear('2027')).to.equal(2027)
      expect(atlasYear('2027-09')).to.equal(2027)
      expect(atlasYear('2027-09-15')).to.equal(2027)
      expect(atlasYear('')).to.equal(null)
      expect(atlasYear(undefined)).to.equal(null)
    })
    it('orders months within a year via fractional years', () => {
      const jan = parseAtlasYear('2027-01') as number
      const dec = parseAtlasYear('2027-12') as number
      expect(dec).to.be.greaterThan(jan)
      expect(Math.floor(jan)).to.equal(2027)
    })
  })

  describe('projectStateAtYear (timeline reveal/dim)', () => {
    // "Now" is pinned for every case below. Whether a target date is a live
    // forecast or a date that has already slipped depends on the real year, so
    // a test that read the clock would quietly change meaning each January.
    const NOW = 2026

    const p = makeProject({
      milestones: [ms('m1', '2029', 'planned'), ms('m2', '2032', 'planned')],
    })

    it('hides the project before its first arrival', () => {
      const s = projectStateAtYear(p, 2028, NOW)
      expect(s.revealed).to.equal(false)
      expect(s.status).to.equal('future')
    })
    it('reveals the project once its arrival year is reached', () => {
      const s = projectStateAtYear(p, 2029, NOW)
      expect(s.revealed).to.equal(true)
      expect(s.status).to.equal('planned')
      expect(s.activeMilestone?.id).to.equal('m1')
    })
    it('marks a project achieved when its arrival actually happened', () => {
      const a = makeProject({ milestones: [ms('m', '2024', 'achieved')] })
      expect(projectStateAtYear(a, 2025, NOW).status).to.equal('achieved')
    })

    // The three ways the scrubber used to claim hardware was on the Moon when
    // it was not. Each of these is a bug report turned into a test.

    it('will not land a mission that has not flown', () => {
      // Targeted at the current year and still only planned: that is a slip,
      // not an arrival, so the Moon does not have it yet...
      const slipped = makeProject({ milestones: [ms('m', '2026', 'planned')] })
      expect(projectStateAtYear(slipped, 2026, NOW).revealed).to.equal(false)
      expect(projectStateAtYear(slipped, 2025, NOW).revealed).to.equal(false)
      // ...but it is still the plan for years genuinely ahead of us.
      expect(projectStateAtYear(slipped, 2027, NOW).revealed).to.equal(true)
    })

    it('will not stand a failed attempt up on the surface', () => {
      const crashed = makeProject({ milestones: [ms('m', '2023', 'cancelled')] })
      expect(projectStateAtYear(crashed, 2025, NOW).revealed).to.equal(false)
      expect(projectDateRange(crashed, NOW)).to.equal(null)
    })

    it('keeps a project with no date and no race off the surface entirely', () => {
      // Earth-side development with nothing on its way to the Moon on a date
      // anyone has named, and no race window to borrow one from.
      const undated = makeProject({ milestones: [] })
      const s = projectStateAtYear(undated, 2050, NOW)
      expect(s.revealed).to.equal(false)
      expect(s.status).to.equal('future')
    })

    // An undated entrant in a race that does have a window is a different
    // case: real hardware with no manifest. It turns up when its race expects
    // the field, so the race is not simply missing from the base.
    it('lands an undated entrant in the year its race expects it', () => {
      const undated = makeProject({ id: 'entrant', milestones: [] })
      const raceYear = raceArrivalYear(undated, [race('2028', '2032')], NOW)
      expect(raceYear).to.equal(2032)
      expect(
        projectStateAtYear(undated, 2031, NOW, raceYear).revealed
      ).to.equal(false)
      const s = projectStateAtYear(undated, 2032, NOW, raceYear)
      expect(s.revealed).to.equal(true)
      expect(s.status).to.equal('planned')
      // Nothing achieved it — there is no milestone to point at.
      expect(s.activeMilestone).to.equal(undefined)
    })

    it("prefers a project's own date over its race window", () => {
      const dated = makeProject({
        id: 'entrant',
        milestones: [ms('m', '2029', 'planned')],
      })
      const raceYear = raceArrivalYear(dated, [race('2028', '2032')], NOW)
      expect(projectStateAtYear(dated, 2029, NOW, raceYear).revealed).to.equal(
        true
      )
    })

    it('will not use a race window to resurrect a failed attempt', () => {
      // It has a date, it just did not survive it. The race window is for
      // hardware with no date at all, not for retrying a crash.
      const crashed = makeProject({
        id: 'entrant',
        milestones: [ms('m', '2023', 'cancelled')],
      })
      const raceYear = raceArrivalYear(crashed, [race('2028', '2032')], NOW)
      expect(projectStateAtYear(crashed, 2040, NOW, raceYear).revealed).to.equal(
        false
      )
    })

    it('ignores Earth-side milestones when deciding what is on the Moon', () => {
      const award = makeProject({
        milestones: [{ ...ms('award', '2023', 'achieved'), location: 'earth' }],
      })
      expect(projectStateAtYear(award, 2050, NOW).revealed).to.equal(false)
    })

    it('flags a delayed arrival and a cancelled follow-on', () => {
      const delayed = makeProject({ milestones: [ms('m', '2030', 'delayed')] })
      expect(projectStateAtYear(delayed, 2030, NOW).status).to.equal('delayed')
      // Hardware that did arrive and whose next step was then cancelled: it is
      // on the Moon, so it shows, but the programme stopping is the headline.
      const stopped = makeProject({
        milestones: [ms('a', '2024', 'achieved'), ms('b', '2030', 'cancelled')],
      })
      expect(projectStateAtYear(stopped, 2029, NOW).status).to.equal('achieved')
      expect(projectStateAtYear(stopped, 2030, NOW).status).to.equal('cancelled')
    })

    // ispace lost its 2030 delivery for Draper and still flies in 2028. The page took the
    // whole lander for cancelled and left its lot empty.
    it('keeps a lander whose later delivery was cancelled while an earlier one still flies', () => {
      const flying = makeProject({
        milestones: [ms('a', '2028', 'planned'), ms('b', '2030', 'cancelled')],
      })
      expect(projectStateAtYear(flying, 2050, NOW).status).to.equal('planned')
      const ispace = SEED_ATLAS.projects.find((p) => p.id === 'ispace-apex')!
      expect(projectStateAtYear(ispace, 2050, NOW).status).to.equal('planned')
    })
  })

  describe('date range helpers', () => {
    const NOW = 2026

    it('computes a project date range', () => {
      const p = makeProject({
        milestones: [ms('a', '2029', 'planned'), ms('b', '2031', 'planned')],
      })
      const r = projectDateRange(p, NOW)
      expect(r?.earliest).to.equal(2029)
      expect(r?.latest).to.equal(2031)
    })

    it('pushes a date that has already slipped to the next open year', () => {
      const p = makeProject({ milestones: [ms('a', '2024', 'planned')] })
      expect(projectDateRange(p, NOW)?.earliest).to.equal(NOW + 1)
    })

    it('spans the whole seed dataset', () => {
      const { min, max } = datasetYearRange(SEED_ATLAS, NOW)
      expect(min).to.be.lessThan(max)
      expect(max).to.be.greaterThan(2030)
    })

    // The scrubber must open on the year of the first real arrival. Starting it
    // earlier gives you years of empty Moon to scrub through, or worse, years
    // furnished with hardware that was only ever announced.
    // How the page itself resolves state: own dates first, race window behind.
    const stateAt = (p: Project, year: number) =>
      projectStateAtYear(
        p,
        year,
        NOW,
        raceArrivalYear(p, SEED_ATLAS.sharedGoals, NOW)
      )

    // The scrubber opens on today. The years before it held one or two landers
    // and never changed between them, and everything those years did hold is
    // still standing at the left edge anyway.
    it('opens the scrubber on today', () => {
      const { min, max } = datasetYearRange(SEED_ATLAS, NOW)
      expect(min).to.equal(NOW)
      expect(max).to.be.greaterThan(min)
      // Whatever landed before today is still on the Moon in the opening year.
      const landedEarly = SEED_ATLAS.projects.filter((p) =>
        p.milestones.some(
          (m) =>
            m.status === 'achieved' &&
            isMoonMilestone(m) &&
            (atlasYear(m.targetDate) ?? Infinity) < NOW
        )
      )
      expect(landedEarly.length).to.be.greaterThan(0)
      for (const p of landedEarly) {
        expect(
          stateAt(p, min).revealed,
          `${p.id} landed before the window and is missing from its first year`
        ).to.equal(true)
      }
    })

    it('never hands out an empty range', () => {
      const stale = { projects: [], sharedGoals: [] }
      const { min, max } = datasetYearRange(stale, NOW)
      expect(max).to.be.greaterThan(min)
    })

    // What the scrubber says about today has to be history, not forecast.
    it('shows only hardware that really got there at the current year', () => {
      for (const p of SEED_ATLAS.projects) {
        if (!stateAt(p, NOW).revealed) continue
        const landed = p.milestones.some(
          (m) =>
            m.status === 'achieved' &&
            isMoonMilestone(m) &&
            (atlasYear(m.targetDate) ?? Infinity) <= NOW
        )
        expect(landed, `${p.id} is shown on the Moon without having landed`).to.equal(
          true
        )
      }
    })

    // The far end of the scrubber is the finished base, so everything in the
    // dataset has to stand somewhere on it. Tightening the arrival rule once
    // emptied the whole regolith-construction district, because none of that
    // field has a manifested lunar date and nothing was standing in for one.
    //
    // A program outside every race with nothing headed for the surface — a
    // paused orbital station, a tower with no delivery date yet — is a record,
    // not a building, and has no lot to stand on.
    it('leaves nothing off the Moon at the end of the timeline', () => {
      const { max } = datasetYearRange(SEED_ATLAS, NOW)
      for (const p of SEED_ATLAS.projects) {
        if (p.sharedGoalIds.length === 0 && projectDateRange(p, NOW) == null) continue
        expect(
          stateAt(p, max).revealed,
          `${p.id} never appears anywhere on the timeline`
        ).to.equal(true)
      }
    })
  })

  // NASA has not named a site for these, so they must not open a district or
  // stand on open regolith beside one. PROMISE joined the Water Ice roster,
  // which has no district of its own; the other three sit in no tree at all.
  it('keeps unsited NASA Moon Base missions off the base', () => {
    const unsited = ['nasa-moonfall', 'nasa-capstone-02', 'nasa-minicast']
    const trees = buildTechTrees(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)
    for (const id of unsited) {
      const p = SEED_ATLAS.projects.find((x) => x.id === id)
      expect(p, `${id} is in the dataset`).to.not.equal(undefined)
      expect(p!.location, `${id} has no location`).to.equal(undefined)
      expect(
        trees.some((t) => t.projects.some((x) => x.id === id)),
        `${id} stands in no tree`
      ).to.equal(false)
    }
    const promise = SEED_ATLAS.projects.find((x) => x.id === 'nasa-promise')
    expect(promise, 'nasa-promise is in the dataset').to.not.equal(undefined)
    expect(promise!.location, 'nasa-promise has no location').to.equal(undefined)
    expect(
      trees.filter((t) => t.projects.some((x) => x.id === 'nasa-promise')).map((t) => t.raceId)
    ).to.deep.equal(['shared-ice'])
  })

  describe('filtering', () => {
    const projects = SEED_ATLAS.projects
    it('filters by organization', () => {
      const nasa = filterProjects(projects, { orgIds: ['nasa'] })
      expect(nasa.length).to.be.greaterThan(0)
      expect(nasa.every((p) => p.orgId === 'nasa')).to.equal(true)
    })
    it('filters by shared goal membership', () => {
      const base = filterProjects(projects, { sharedGoalId: 'shared-habitat' })
      expect(base.length).to.be.greaterThan(1)
      expect(base.every((p) => p.sharedGoalIds.includes('shared-habitat'))).to.equal(true)
    })
    it('finds the landing-pad race competitors', () => {
      const racers = filterProjects(projects, { sharedGoalId: 'shared-landing-pads' })
      expect(racers.length).to.be.greaterThan(2)
      expect(racers.every((p) => p.type === 'construction')).to.equal(true)
    })
  })

  describe('tech trees (one surface site per race)', () => {
    const trees = buildTechTrees(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)

    it('gives every located surface project a site', () => {
      const surface = SEED_ATLAS.projects.filter(
        (p) => p.location && p.type !== 'orbital'
      )
      const grouped = new Set(trees.flatMap((t) => t.projects.map((p) => p.id)))
      for (const p of surface) {
        expect(grouped.has(p.id), `${p.id} has no site`).to.equal(true)
      }
    })

    it('only repeats a competitor across trees when two races declare it', () => {
      // Chang'e-7 runs in Touchdown and in Water Ice, and is entitled to appear
      // in both rosters. Anything repeated WITHOUT two goals claiming it would
      // be a grouping bug, not a dual entry.
      const seen = new Map<string, string[]>()
      for (const t of trees) {
        for (const p of t.projects) {
          seen.set(p.id, [...(seen.get(p.id) ?? []), t.raceId])
        }
      }
      for (const [pid, raceIds] of seen) {
        if (raceIds.length < 2) continue
        const declaring = SEED_ATLAS.sharedGoals.filter((g) =>
          g.projectIds.includes(pid)
        )
        expect(declaring.length, `${pid} is in ${raceIds.join(', ')}`).to.equal(
          raceIds.length
        )
      }
    })

    it('keeps a leftover type group to the hardware it is named for', () => {
      for (const t of trees) {
        if (t.goal) continue
        expect(t.raceId).to.equal(`type:${t.category}`)
        for (const p of t.projects) {
          expect(p.type, `${p.id} in ${t.raceId}`).to.equal(t.category)
        }
      }
    })

    it('excludes orbital and unlocated projects from surface sites', () => {
      const ids = new Set(trees.flatMap((t) => t.projects.map((p) => p.id)))
      expect(ids.has('nasa-gateway')).to.equal(false)
    })

    it('keys a race on its goal id, not on its hardware type', () => {
      const construction = trees.find((t) => t.raceId === 'shared-landing-pads')
      expect(construction?.goal?.id).to.equal('shared-landing-pads')
      const lander = trees.find((t) => t.raceId === 'shared-next-landing')
      expect(lander?.goal?.id).to.equal('shared-next-landing')
      expect(lander?.category).to.equal('lander')
    })

    it('falls back to a goal listing a member when no category race exists', () => {
      const orphan = makeProject({
        id: 'orphan',
        type: 'power',
        location: { lat: -89, lon: 0 },
      })
      const [tree] = buildTechTrees(
        [orphan],
        [
          {
            id: 'borrowed',
            title: 'A goal that lists the member but declares another category',
            description: '',
            projectIds: ['orphan'],
            category: 'isru_plant',
            sources: [],
          },
        ]
      )
      expect(tree.goal?.id).to.equal('borrowed')
    })

    // The regression this whole keying exists for. Grouping by hardware type
    // gave one tree per type and silently dropped the second race of a type:
    // First Tracks and the crewed LTV are both rover races, Water Ice and
    // Touchdown are both lander races, and only one of each survived. A dropped
    // race has no district, no marker and no legend row, so it is invisible
    // rather than merely wrong.
    it('never drops a race because another one runs the same hardware', () => {
      const placed = new Set(
        SEED_ATLAS.projects.filter((p) => p.location).map((p) => p.id)
      )
      const expected = SEED_ATLAS.sharedGoals.filter((g) =>
        g.projectIds.some((id) =>
          SEED_ATLAS.projects.some(
            (p) => p.id === id && p.type !== 'orbital'
          )
        )
      )
      for (const goal of expected) {
        const tree = trees.find((t) => t.raceId === goal.id)
        expect(tree, `${goal.id} has no site`).to.not.equal(undefined)
        expect(tree!.goal?.id).to.equal(goal.id)
      }
      // And specifically the pairs that used to collide.
      for (const [a, b] of [
        ['shared-next-landing', 'shared-ice'],
        ['shared-lunar-rover', 'shared-first-tracks'],
      ]) {
        expect(trees.find((t) => t.raceId === a), a).to.not.equal(undefined)
        expect(trees.find((t) => t.raceId === b), b).to.not.equal(undefined)
      }
      expect(placed.size).to.be.greaterThan(0)
    })

    // A race with no coordinates anywhere still gets a site: the colony layout
    // assigns every plot from the base plan, so requiring a location here only
    // hid the ladder races nobody had placed yet.
    it('sites a race whose competitors have no coordinates', () => {
      const firstTracks = trees.find((t) => t.raceId === 'shared-first-tracks')
      expect(firstTracks, 'First Tracks has no site').to.not.equal(undefined)
      expect(firstTracks!.projects.length).to.be.greaterThan(1)
      expect(
        firstTracks!.projects.every((p) => !p.location),
        'fixture drifted: First Tracks now has placed competitors'
      ).to.equal(true)
    })

    // Every entrant in a race has to be a member of the site that opens it,
    // otherwise the panel lists a competitor the globe can never show.
    it('keeps each race\'s competitors inside its own category', () => {
      for (const goal of SEED_ATLAS.sharedGoals) {
        if (!goal.category) continue
        for (const pid of goal.projectIds) {
          const p = SEED_ATLAS.projects.find((x) => x.id === pid)
          expect(p?.type, `${goal.id} -> ${pid}`).to.equal(goal.category)
        }
      }
    })

    it('anchors a site at its own race region, not a borrowed goal region', () => {
      const construction = trees.find((t) => t.category === 'construction')
      expect(construction?.location).to.deep.equal({ lat: -88, lon: 60 })
      // power borrows the ISRU goal (no location, different category) so it
      // must fall back to the member centroid, not any goal anchor.
      const power = trees.find((t) => t.category === 'power')
      expect(power).to.not.equal(undefined)
      expect(power!.location.lat).to.be.within(-90, 90)
      expect(power!.location.lon).to.be.within(-180, 180)
    })

    it('applies after filtering, so filtered-out hardware has no site', () => {
      const landersOnly = filterProjects(SEED_ATLAS.projects, {
        types: ['lander'],
      })
      const filtered = buildTechTrees(landersOnly, SEED_ATLAS.sharedGoals)
      expect(filtered.length).to.be.greaterThan(0)
      for (const tree of filtered) {
        for (const p of tree.projects) {
          expect(p.type, `${p.id} survived a lander-only filter`).to.equal(
            'lander'
          )
        }
      }
    })
  })

  describe('tableland index projection', () => {
    it('projects one row per project with lat/lon + date bounds', () => {
      const rows = indexRowsFromDataset(SEED_ATLAS, 'bafyTESTCID')
      expect(rows.length).to.equal(SEED_ATLAS.projects.length)
      for (const row of rows) {
        expect(row.cid).to.equal('bafyTESTCID')
        expect(row.projectId).to.be.a('string')
      }
    })
  })

  describe('seed dataset integrity', () => {
    it('every project references a real organization', () => {
      const orgIds = new Set(SEED_ATLAS.organizations.map((o) => o.id))
      for (const p of SEED_ATLAS.projects) {
        expect(orgIds.has(p.orgId), `project ${p.id} orgId`).to.equal(true)
      }
    })
    it('every shared-goal projectId references a real project, and vice versa', () => {
      const projectIds = new Set(SEED_ATLAS.projects.map((p) => p.id))
      for (const g of SEED_ATLAS.sharedGoals) {
        for (const pid of g.projectIds) {
          expect(projectIds.has(pid), `goal ${g.id} -> ${pid}`).to.equal(true)
        }
      }
      const goalIds = new Set(SEED_ATLAS.sharedGoals.map((g) => g.id))
      for (const p of SEED_ATLAS.projects) {
        for (const gid of p.sharedGoalIds) {
          expect(goalIds.has(gid), `project ${p.id} -> ${gid}`).to.equal(true)
        }
      }
    })
    it('every project and milestone carries at least one source', () => {
      for (const p of SEED_ATLAS.projects) {
        expect(p.sources.length, `project ${p.id}`).to.be.greaterThan(0)
        for (const m of p.milestones) {
          expect(m.sources.length, `milestone ${m.id}`).to.be.greaterThan(0)
        }
      }
    })
    it('roster statuses, when present, are valid values', () => {
      const valid = new Set(['listed', 'invited', 'consented', 'declined'])
      for (const p of SEED_ATLAS.projects) {
        if (p.rosterStatus !== undefined) {
          expect(valid.has(p.rosterStatus), `project ${p.id} rosterStatus`).to.equal(true)
        }
      }
    })
    it('every competitor in a race (goal with criteria) declares a roster status', () => {
      const projectMap = new Map(SEED_ATLAS.projects.map((p) => [p.id, p]))
      for (const g of SEED_ATLAS.sharedGoals) {
        if (!g.criteria?.length) continue
        for (const pid of g.projectIds) {
          const p = projectMap.get(pid)
          expect(p?.rosterStatus, `race ${g.id} competitor ${pid}`).to.be.a('string')
        }
      }
    })
    it('maps roster status to official / unofficial instead of curator jargon', () => {
      expect(participationKind(undefined)).to.equal(undefined)
      expect(participationKind('consented')).to.equal('official')
      expect(participationKind('listed')).to.equal('unofficial')
      expect(participationKind('invited')).to.equal('unofficial')
      expect(participationKind('declined')).to.equal('declined')
      expect(PARTICIPATION_LABEL.unofficial).to.match(/Unofficial/i)
      expect(PARTICIPATION_LABEL.unofficial).to.not.match(/^listed$/i)
    })
    it('capability criteria are well-formed and goals with criteria are sourced', () => {
      for (const g of SEED_ATLAS.sharedGoals) {
        if (!g.criteria) continue
        expect(g.criteria.length, `goal ${g.id} criteria`).to.be.greaterThan(0)
        expect(g.sources.length, `goal ${g.id} sources`).to.be.greaterThan(0)
        const ids = new Set<string>()
        for (const c of g.criteria) {
          expect(c.id, `criterion in ${g.id}`).to.be.a('string').and.not.equal('')
          expect(c.statement, `criterion ${c.id}`).to.be.a('string').and.not.equal('')
          expect(ids.has(c.id), `duplicate criterion id ${c.id} in ${g.id}`).to.equal(false)
          ids.add(c.id)
        }
      }
    })
    it('race goals with a globe anchor have valid coordinates and a region label', () => {
      for (const g of SEED_ATLAS.sharedGoals) {
        if (!g.location) continue
        expect(g.location.lat, `goal ${g.id} lat`).to.be.within(-90, 90)
        expect(g.location.lon, `goal ${g.id} lon`).to.be.within(-180, 180)
        expect(g.regionLabel, `goal ${g.id} regionLabel`).to.be.a('string').and.not.equal('')
      }
    })
    it('market payout splits sum to 1', () => {
      for (const g of SEED_ATLAS.sharedGoals) {
        const split = g.market?.payoutSplit
        if (!split) continue
        expect(split.capability + split.flight, `goal ${g.id} payoutSplit`).to.be.closeTo(1, 1e-9)
      }
    })
    it('a goal that declares a race category lists competitors of that category', () => {
      const projectMap = new Map(SEED_ATLAS.projects.map((p) => [p.id, p]))
      for (const g of SEED_ATLAS.sharedGoals) {
        if (!g.category) continue
        const ofCategory = g.projectIds.filter(
          (pid) => projectMap.get(pid)?.type === g.category
        )
        expect(
          ofCategory.length,
          `goal ${g.id} has no ${g.category} competitor`
        ).to.be.greaterThan(0)
      }
    })
    it('does not rank a planned race off curator priors', () => {
      expect(formatPlace(1)).to.equal('1st')
      expect(formatPlace(2)).to.equal('2nd')
      expect(formatPlace(3)).to.equal('3rd')
      expect(formatPlace(11)).to.equal('11th')
      expect(formatPlace(12)).to.equal('12th')
      const lander = sharedGoalById(SEED_ATLAS, 'shared-crewed-lander')
      expect(lander).to.exist
      expect(lander!.market?.status).to.equal('planned')
      expect(
        raceStandingForProject('blue-origin-blue-moon-mk2', lander!)
      ).to.equal(undefined)
      expect(
        raceStandingForProject('not-a-competitor', lander!)
      ).to.equal(undefined)
      // The crewed-rover district's name cards read this helper. Its priors
      // are 52/44/4, which is what used to render as "1st · 52%" over CLV-1.
      const rover = sharedGoalById(SEED_ATLAS, 'shared-lunar-rover')
      expect(rover!.market?.status).to.equal('planned')
      expect(raceStandingForProject('astrolab-flex', rover!)).to.equal(undefined)
    })
    it('surfaces place and odds once the market is live', () => {
      const lander = sharedGoalById(SEED_ATLAS, 'shared-crewed-lander')!
      const live = {
        ...lander,
        market: { ...lander.market!, status: 'live' as const },
      }
      const blue = raceStandingForProject('blue-origin-blue-moon-mk2', live)
      expect(blue?.place).to.equal(2)
      expect(blue?.fieldSize).to.equal(2)
      expect(Math.round((blue?.probability ?? 0) * 100)).to.equal(36)
      const starship = raceStandingForProject('spacex-starship-hls', live)
      expect(starship?.place).to.equal(1)
    })
    it('at most one goal declares each race category', () => {
      const seen = new Map<string, string>()
      for (const g of SEED_ATLAS.sharedGoals) {
        if (!g.category) continue
        expect(
          seen.has(g.category),
          `category ${g.category} raced by ${seen.get(g.category)} and ${g.id}`
        ).to.equal(false)
        seen.set(g.category, g.id)
      }
    })
  })

  describe('settlement presence', () => {
    const now = 2026

    function presenceAt(year: number): Map<string, number> {
      const trees = buildTechTrees(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)
      const presence = new Map<string, number>()
      for (const tree of trees) {
        let opacity = 0
        for (const project of tree.projects) {
          const raceYear = raceArrivalYear(project, SEED_ATLAS.sharedGoals, now)
          const state = projectStateAtYear(project, year, now, raceYear)
          opacity = Math.max(opacity, TIME_STATUS_OPACITY[state.status])
        }
        presence.set(tree.raceId, opacity)
      }
      return presence
    }

    it('follows the construction race at the present, not the first lander', () => {
      const trees = buildTechTrees(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)
      const presence = presenceAt(now)
      const fleet = trees.filter((tree) => tree.category === 'construction')
      expect(fleet.length).to.be.greaterThan(0)
      expect(presence.has('construction')).to.equal(false)
      const fleetOpacity = Math.max(
        ...fleet.map((tree) => presence.get(tree.raceId) ?? 0)
      )
      const loudest = Math.max(...presence.values())
      expect(fleetOpacity).to.be.lessThan(loudest)
      expect(settlementPresence(trees, presence)).to.equal(fleetOpacity)
    })

    it('keeps a construction race at zero from lighting the rest of the base', () => {
      const trees = [
        { raceId: 'shared-landing-pads', category: 'construction' as const },
        { raceId: 'shared-next-landing', category: 'lander' as const },
      ]
      const presence = new Map<string, number>([
        ['shared-landing-pads', 0],
        ['shared-next-landing', 1],
      ])
      expect(settlementPresence(trees, presence)).to.equal(0)
    })

    it('falls back to the loudest site when the construction race is filtered out', () => {
      const trees = [{ raceId: 'shared-next-landing', category: 'lander' as const }]
      const presence = new Map<string, number>([['shared-next-landing', 0.4]])
      expect(settlementPresence(trees, presence)).to.equal(0.4)
      expect(settlementPresence([], new Map())).to.equal(0)
    })
  })
})

// Water Ice has no district — Touchdown owns the lander zone — so the camera
// can only go where its members are already standing. VIPER has no plot and is
// drawn on MK1's deck, so MK1 is the stand. IM-4 has no plot and no host.
describe('standIdsForRace — hardware a district-less race can be flown to', () => {
  const touchdown = new Set([
    'astrobotic-griffin',
    'im-nova-c',
    'firefly-blue-ghost',
    'blue-origin-blue-moon-mk1',
    'cnsa-change-7',
    'ispace-apex',
  ])
  const carriedBy = { 'blue-origin-viper': 'blue-origin-blue-moon-mk1' }
  // IM-4 is a later Nova-C. It has no pad of its own; the one in Touchdown is
  // the lander.
  const sameVehicle = { 'im-4-volatiles': 'im-nova-c' }

  it('flies Water Ice to every member that is actually standing', () => {
    const ice = sharedGoalById(SEED_ATLAS, 'shared-ice')
    expect(ice, 'shared-ice').to.not.equal(undefined)
    expect(
      standIdsForRace(
        ice!.projectIds,
        (id) => touchdown.has(id),
        carriedBy,
        sameVehicle
      )
    ).to.deep.equal([
      'cnsa-change-7',
      'blue-origin-blue-moon-mk1',
      'im-nova-c',
    ])
  })

  it('treats IM-4 as the Nova-C already in the landing zone', () => {
    const im4 = SEED_ATLAS.projects.find((p) => p.id === 'im-4-volatiles')
    expect(im4, 'im-4-volatiles').to.not.equal(undefined)
    expect(im4!.summary).to.match(/Nova-C/)
    expect(touchdown.has('im-4-volatiles')).to.equal(false)
    expect(
      standIdsForRace(
        ['im-4-volatiles'],
        (id) => touchdown.has(id),
        carriedBy,
        sameVehicle
      )
    ).to.deep.equal(['im-nova-c'])
  })
})

describe('racesSharingDistrict — races that can be opened from one district', () => {
  const touchdownIds = [
    'astrobotic-griffin',
    'im-nova-c',
    'firefly-blue-ghost',
    'blue-origin-blue-moon-mk1',
    'cnsa-change-7',
    'ispace-apex',
  ]
  const plotted = new Set([...touchdownIds, 'rover-a', 'rover-b'])
  const carriedBy = { 'blue-origin-viper': 'blue-origin-blue-moon-mk1' }
  const sameVehicle = { 'im-4-volatiles': 'im-nova-c' }
  const ice = sharedGoalById(SEED_ATLAS, 'shared-ice')!
  const races = [
    { raceId: 'shared-next-landing', memberIds: touchdownIds },
    { raceId: 'shared-ice', memberIds: ice.projectIds },
    { raceId: 'shared-rovers', memberIds: ['rover-a', 'rover-b'] },
    { raceId: 'shared-earthside', memberIds: ['not-on-the-base'] },
  ]
  const districts = new Set(['shared-next-landing', 'shared-rovers'])
  const sharing = (raceId: string) =>
    racesSharingDistrict(
      raceId,
      races,
      (id) => districts.has(id),
      (id) => plotted.has(id),
      carriedBy,
      sameVehicle
    )

  it('offers Water Ice from the lander district, owner first', () => {
    expect(sharing('shared-next-landing')).to.deep.equal(['shared-next-landing', 'shared-ice'])
  })

  it('offers the same pair with Water Ice open', () => {
    expect(sharing('shared-ice')).to.deep.equal(['shared-next-landing', 'shared-ice'])
  })

  it('offers nothing in a district only one race lives in', () => {
    expect(sharing('shared-rovers')).to.deep.equal([])
  })

  it('offers nothing for a race with no hardware on the base', () => {
    expect(sharing('shared-earthside')).to.deep.equal([])
  })
})

describe('treeForProjectClick — a competitor entered in two races', () => {
  const trees = buildTechTrees(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)
  // Same membership the colony hands the page: a race's declared competitors.
  const surfaceTrees = trees
    .map((t) =>
      t.goal
        ? {
            ...t,
            projects: t.projects.filter((p) => t.goal!.projectIds.includes(p.id)),
          }
        : t
    )
    .filter((t) => t.projects.length > 0)
  // Touchdown owns the lander zone. The crewed landing and Water Ice do not.
  const hasDistrict = (raceId: string) => raceId === 'shared-next-landing'
  const click = (
    projectId: string,
    opts?: { openRaceId?: string | null; fromDeepLink?: boolean }
  ) =>
    treeForProjectClick(projectId, surfaceTrees, trees, {
      hasDistrict,
      ...opts,
    })?.raceId

  it('sorts the crewed landing ahead of Touchdown, and both list Starship', () => {
    const ids = surfaceTrees.map((t) => t.raceId)
    expect(ids.indexOf('shared-crewed-lander')).to.be.greaterThan(-1)
    expect(ids.indexOf('shared-crewed-lander')).to.be.lessThan(ids.indexOf('shared-next-landing'))
    for (const raceId of ['shared-crewed-lander', 'shared-next-landing']) {
      const tree = surfaceTrees.find((t) => t.raceId === raceId)
      expect(tree?.projects.some((p) => p.id === 'spacex-starship-hls')).to.equal(true)
    }
  })

  it('opens Starship in Touchdown when that market is already open', () => {
    expect(click('spacex-starship-hls', { openRaceId: 'shared-next-landing' })).to.equal(
      'shared-next-landing'
    )
  })

  it('opens Starship in Touchdown from the pad when no race is open', () => {
    expect(click('spacex-starship-hls')).to.equal('shared-next-landing')
  })

  it('sends a Starship click from another district to Touchdown', () => {
    expect(click('spacex-starship-hls', { openRaceId: 'shared-first-tracks' })).to.equal(
      'shared-next-landing'
    )
  })

  it('does not let a leftover crewed race win a Starship deep link', () => {
    expect(
      click('spacex-starship-hls', {
        openRaceId: 'shared-crewed-lander',
        fromDeepLink: true,
      })
    ).to.equal('shared-next-landing')
  })

  it('stays on the crewed roster when that race is what was clicked', () => {
    expect(click('spacex-starship-hls', { openRaceId: 'shared-crewed-lander' })).to.equal(
      'shared-crewed-lander'
    )
  })

  it('keeps Chang\'e-7 on Water Ice when that roster is open', () => {
    expect(click('cnsa-change-7', { openRaceId: 'shared-ice' })).to.equal('shared-ice')
  })

  it('opens a one-race lander on its own race', () => {
    expect(click('firefly-blue-ghost')).to.equal('shared-next-landing')
  })
})

describe('dimmedClickOpensSite — a click made while another race is open', () => {
  const hasDistrict = (raceId: string) => raceId === 'shared-next-landing'
  // The colony keeps Starship off the lander packing and plants it on the
  // crewed pad. Touchdown still owns the lander district.
  const keptOffDistrict = (projectId: string) => projectId === 'spacex-starship-hls'
  const opens = (
    projectId: string,
    raceId: string,
    opts?: { openRaceId?: string | null; fromDeepLink?: boolean }
  ) =>
    dimmedClickOpensSite(projectId, raceId, {
      hasDistrict,
      keptOffDistrict,
      ...opts,
    })

  it('selects Starship instead of framing the Touchdown lander row', () => {
    expect(
      opens('spacex-starship-hls', 'shared-next-landing', {
        openRaceId: 'shared-first-tracks',
      })
    ).to.equal(false)
  })

  it('still opens the district for a cargo lander standing in that row', () => {
    expect(
      opens('firefly-blue-ghost', 'shared-next-landing', {
        openRaceId: 'shared-first-tracks',
      })
    ).to.equal(true)
  })

  it('still frames a district-less race on the plots that can be seen', () => {
    expect(
      opens('spacex-starship-hls', 'shared-crewed-lander', {
        openRaceId: 'shared-first-tracks',
      })
    ).to.equal(true)
  })

  it('does not redirect a click made with that race already open', () => {
    expect(
      opens('spacex-starship-hls', 'shared-next-landing', {
        openRaceId: 'shared-next-landing',
      })
    ).to.equal(false)
  })

  it('does not redirect a deep link', () => {
    expect(
      opens('firefly-blue-ghost', 'shared-next-landing', {
        openRaceId: 'shared-first-tracks',
        fromDeepLink: true,
      })
    ).to.equal(false)
  })

  it('does not redirect when no race is open', () => {
    expect(opens('firefly-blue-ghost', 'shared-next-landing')).to.equal(false)
  })
})
