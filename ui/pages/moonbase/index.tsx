import {
  CameraIcon,
  GlobeAltIcon,
  PlayIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CAPABILITY_LADDER, isLadderGoal } from '@/lib/deprize/capabilityLadder'
import { findDePrizeIdForGoal, isCompetitiveRace } from '@/lib/deprize/competitions'
import { UNIT } from '@/lib/deprize/constants'
import { fmtPrizeEth } from '@/lib/deprize/format'
import { mergeLiveMarketInto } from '@/lib/deprize/goal-market'
import { useDePrizeGoalOdds } from '@/lib/deprize/useDePrizeGoalOdds'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { SEED_ATLAS } from '@/lib/lunar-atlas'
import { CREWED_PAD_PROJECT_ID } from '@/lib/lunar-atlas/baseplan'
import { useSitedColony } from '@/lib/lunar-atlas/colonyLayout'
import {
  PROJECT_TYPE_LABEL,
  TIME_STATUS_OPACITY,
  earthSideVenue,
  orgColor,
} from '@/lib/lunar-atlas/display'
import { centroidDirection, vector3ToLatLon } from '@/lib/lunar-atlas/geo'
import type { Vec3 } from '@/lib/lunar-atlas/geo'
import {
  atlasNowYear,
  buildTechTrees,
  datasetYearRange,
  dimmedClickOpensSite,
  filterProjects,
  milestoneArrivalYear,
  orgById,
  projectById,
  projectStateAtYear,
  raceArrivalYear,
  sharedGoalById,
  standIdsForRace,
  treeForProjectClick,
  marketShowsOdds,
} from '@/lib/lunar-atlas/selectors'
import { SKY_STATIONS, stationLatLon } from '@/lib/lunar-atlas/skyplan'
import { buriedVault, vaultAxisBearingDeg } from '@/lib/lunar-atlas/subplan'
import type { Project, SharedGoal } from '@/lib/lunar-atlas/types'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Head from '@/components/layout/Head'
import IntroStrip from '@/components/moonbase/IntroStrip'
import ScoreBoard from '@/components/my-moonbase/ScoreBoard'
import Legend, { type RaceEntry } from '@/components/lunar-atlas/Legend'
import type { MarkerStyle } from '@/components/lunar-atlas/MarkerLayer'
import { rankedMembers } from '@/components/lunar-atlas/MarkerLayer'
import type { GlobeFocus } from '@/components/lunar-atlas/MoonGlobe'
import MoonGlobeLazy from '@/components/lunar-atlas/MoonGlobeLazy'
import {
  CARRIED_BY,
  SAME_VEHICLE,
  hasOwnModel,
  displaySizeM,
} from '@/components/lunar-atlas/ProjectModel'
import ProjectPanel from '@/components/lunar-atlas/ProjectPanel'
import SharedGoalPanel from '@/components/lunar-atlas/SharedGoalPanel'
import TechTreePanel from '@/components/lunar-atlas/TechTreePanel'
import TimelineScrubber, { type YearArrival } from '@/components/lunar-atlas/TimelineScrubber'

export default function MoonBaseZeroIndex() {
  const router = useRouter()
  const dataset = SEED_ATLAS
  const { selectedChain: chain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address

  const [focus, setFocus] = useState<GlobeFocus>(null)
  // Selection is layered: a race site opens the race/market view; picking a
  // competitor there selects a project, which swaps the site's generic model
  // for the company-specific one. Keyed by TechTree.raceId — a goal id for a
  // declared race, `type:<category>` for surface hardware with no race.
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null)
  // The race/tree a selected competitor was opened from, so the project panel
  // can offer a one-click return to that competitor list.
  const [raceReturn, setRaceReturn] = useState<{ kind: 'goal' | 'tree'; id: string } | null>(null)
  const [hoveredRaceId, setHoveredRaceId] = useState<string | null>(null)
  // Organizations are the one remaining filter. Project TYPE used to be another,
  // but a race is a type — "the fission power race" and "projects of type power"
  // select the same hardware — so the race list below replaced it rather than
  // sitting beside it offering the same cut twice.
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([])

  // What the timeline is allowed to talk about.
  //
  // A project the base cannot show — nothing placed for it and no model ever
  // authored — has no hardware anywhere in the scene. Counting it puts a bar on
  // the histogram and a name in the hover card for something the user then
  // cannot find at any camera position, which is worse than omitting it: the
  // scrubber's whole claim is that it describes the base. Today that is the
  // seven-strong night-power field, which has no surface location in the
  // dataset, plus Gateway (in orbit, never on the base) and ispace's HAKUTO-R.
  //
  // A project that IS placed stays even without a model of its own — standing
  // as the generic shape for its type is a stand-in, not an absence. So does
  // one that has a model but no lot yet, because the asset exists and the gap
  // is in placement; hiding those would bury the fact that they need a home.
  //
  // Read off the unfiltered dataset on purpose: the year range and the bar
  // heights are a property of the atlas, not of whichever orgs are filtered in,
  // and having them reshuffle on a legend click would make the axis useless.
  const timelineProjects = useMemo(() => {
    const placed = new Set(
      buildTechTrees(dataset.projects, dataset.sharedGoals)
        .flatMap((t) =>
          t.goal ? t.projects.filter((p) => t.goal!.projectIds.includes(p.id)) : t.projects
        )
        .map((p) => p.id)
    )
    return dataset.projects.filter((p) => placed.has(p.id) || hasOwnModel(p))
  }, [dataset.projects, dataset.sharedGoals])

  const yearRange = useMemo(
    () =>
      datasetYearRange({
        projects: timelineProjects,
        sharedGoals: dataset.sharedGoals,
      }),
    [timelineProjects, dataset.sharedGoals]
  )
  const [year, setYear] = useState(yearRange.max)
  const [playing, setPlaying] = useState(false)
  // Everything the base could not actually have — this page's own panels, the
  // beacons and the floating names in the scene — out of the way at once, so
  // what's left is just the Moon and the hardware on it. The scene is
  // photographic enough now that the furniture is the only thing between it and
  // a usable image, and there was no way to get one without one.
  const [cinematic, setCinematic] = useState(false)

  // This is a fixed, fullscreen scene — it must never scroll. The shared Layout
  // gives <main> `pt-16` on top of `min-h-screen`, making the document ~4rem
  // taller than the viewport, so a two-finger scroll over the HUD (the globe
  // canvas eats wheel events itself) drifts the whole page. Lock the document
  // scroll while this page is mounted and restore it on unmount.
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
    }
  }, [])

  // Escape leaves the clean view. Bound only while it's on, so it can't shadow
  // Escape's meaning anywhere else on the page, and because the one control
  // still on screen is deliberately small enough to be missed.
  useEffect(() => {
    if (!cinematic) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCinematic(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cinematic])

  // The year each competitor with no Moon date of its own is taken to arrive,
  // from the target window of the race it runs in. Resolved once here so the
  // markers, the scrubber range and the histogram all place it identically.
  const raceYears = useMemo(() => {
    const now = atlasNowYear()
    const years = new Map<string, number | null>()
    for (const p of dataset.projects) {
      years.set(p.id, raceArrivalYear(p, dataset.sharedGoals, now))
    }
    return years
  }, [dataset.projects, dataset.sharedGoals])

  // What arrives at the Moon in a given year, on the same rule the markers use,
  // so a tall bar means "a lot lands this year" — not "a lot of contracts were
  // signed", and not "a lot was once hoped for this year". Milestones that
  // failed, or whose date has slipped by, count at the year they can honestly
  // be shown rather than the year they were promised.
  //
  // The entries are carried alongside the count, not just the count, because
  // the scrubber names them on hover (see TimelineScrubber). Built in the one
  // pass so a bar's height and the card behind it can never disagree about
  // what is in that year.
  const histogram = useMemo(() => {
    const now = atlasNowYear()
    const orgNames = new Map(dataset.organizations.map((o) => [o.id, o.name]))
    const byYear = new Map<number, YearArrival[]>()
    const add = (y: number, arrival: YearArrival) => {
      const at = Math.floor(y)
      const bucket = byYear.get(at)
      if (bucket) bucket.push(arrival)
      else byYear.set(at, [arrival])
    }
    for (const p of timelineProjects) {
      const org = orgNames.get(p.orgId)
      let dated = false
      for (const m of p.milestones) {
        const y = milestoneArrivalYear(m, now)
        if (y == null) continue
        dated = true
        add(y, {
          projectId: p.id,
          project: p.name,
          org,
          milestone: m.title,
        })
      }
      if (dated) continue
      // Undated entrant: one bar, in the year its race expects the field. It is
      // named on the card as such — the date is the race's, not this project's,
      // and presenting it as a landing would put words in a program's mouth.
      const race = raceYears.get(p.id)
      if (race != null) {
        add(race, {
          projectId: p.id,
          project: p.name,
          org,
          expectedBy: PROJECT_TYPE_LABEL[p.type],
        })
      }
    }
    return Array.from(byYear.entries())
      .map(([year, arrivals]) => ({ year, count: arrivals.length, arrivals }))
      .sort((a, b) => a.year - b.year)
  }, [timelineProjects, dataset.organizations, raceYears])

  // Auto-advance the year while playing; stop at the end.
  const yearRef = useRef(year)
  yearRef.current = year
  useEffect(() => {
    if (!playing) return
    if (yearRef.current >= yearRange.max) setYear(yearRange.min)
    const id = setInterval(() => {
      const next = yearRef.current + 1
      if (next >= yearRange.max) {
        setYear(yearRange.max)
        setPlaying(false)
      } else {
        setYear(next)
      }
    }, 750)
    return () => clearInterval(id)
  }, [playing, yearRange.min, yearRange.max])

  const filteredProjects = useMemo(
    () =>
      filterProjects(dataset.projects, {
        orgIds: selectedOrgIds.length ? selectedOrgIds : undefined,
      }),
    [dataset.projects, selectedOrgIds]
  )

  // Mount one DePrize market — the open race, or the race a competitor
  // panel was opened from. Clearing selectedGoalId to show ProjectPanel
  // must not drop the market, or Predict would vanish and force a trip back.
  // raceReturn is only that origin race when this project is on it:
  // `/moonbase/[projectId]` reuses this page, so a leftover race must not win.
  const oddsGoalId = useMemo(() => {
    if (selectedGoalId) return selectedGoalId
    if (!selectedProjectId) return undefined
    const project = projectById(dataset, selectedProjectId)
    if (!project) return undefined
    if (raceReturn?.kind === 'goal') {
      const returned = sharedGoalById(dataset, raceReturn.id)
      if (
        returned &&
        isCompetitiveRace(returned.projectIds.length) &&
        returned.projectIds.includes(project.id)
      ) {
        return raceReturn.id
      }
    }
    return project.sharedGoalIds.find((id) => {
      const goal = sharedGoalById(dataset, id)
      return !!goal && isCompetitiveRace(goal.projectIds.length)
    })
  }, [selectedGoalId, raceReturn, selectedProjectId, dataset])

  const liveOdds = useDePrizeGoalOdds(chain, oddsGoalId, userAddress)
  const { totalFunding, isLoading: isLoadingPrizePool } = useTotalFunding(
    liveOdds.jbProjectId,
    chain
  )
  const prizePoolLabel =
    liveOdds.jbProjectId !== undefined && !isLoadingPrizePool
      ? `${fmtPrizeEth(Number(totalFunding) / Number(UNIT))} ETH`
      : undefined

  // Bumped after a cash-out or claim so positions and the prize pool refresh.
  const [refreshNonce, setRefreshNonce] = useState(0)
  const payoutPending = liveOdds.market.marketConfigured && !liveOdds.market.payoutSettled

  const handleRaceMarketDone = () => {
    liveOdds.refresh()
    setRefreshNonce((n) => n + 1)
  }
  // Depend on the bridge fields, not the result object — the hook returns a
  // fresh object every render and would rebuild trees on every hover/frame.
  // Pass the dataset array itself, not a copy: mergeLiveMarketInto returns the
  // same reference when nothing merged, which keeps buildTechTrees and the
  // colony layout memos from recomputing for unbound races.
  const sharedGoals = useMemo(
    () => mergeLiveMarketInto(dataset.sharedGoals, oddsGoalId, liveOdds),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional field deps
    [
      dataset.sharedGoals,
      oddsGoalId,
      liveOdds.deprizeId,
      liveOdds.status,
      liveOdds.fieldOdds,
      liveOdds.oddsByProjectId,
    ]
  )

  // One district per capability category (post-filter, so legend filters hide
  // whole districts when their members are filtered out). Live odds for the
  // open race flow in via sharedGoals so rankedMembers / Legend inherit them.
  // Shared plot and district positions so markers, models, roads and camera
  // focus all agree on where each competitor stands.
  const { trees, surfaceTrees, layout, sitedTrees } = useSitedColony(filteredProjects, sharedGoals)

  // Which competitors stay lit while a race is open.
  //
  // Selecting a race dims every district but its own, which is right until the
  // open race has no district — and two of them never will. Water Ice is a
  // question about publishing ice data, not a hardware type, so it loses the
  // lander zone to Touchdown and stands nowhere. Yet it is plainly on the base:
  // Chang'e-7 is out there in Touchdown's lander row, and VIPER is beside MK1
  // in the same row. Without this set, opening Water Ice greyed the whole
  // settlement to 0.28 and lit nothing at all — the one interaction that should
  // have pointed at its hardware instead hid it.
  //
  // So light a race's members wherever they happen to stand, plus whoever is
  // carrying them and whichever vehicle they share. VIPER has no plot of its
  // own and is drawn inside MK1, so MK1 is what has to stay lit for the rover
  // to be visible. IM-4 is the Nova-C already in the same row.
  const litProjectIds = useMemo(() => {
    const lit = new Set<string>()
    if (!selectedRaceId) return lit
    const open = surfaceTrees.find((t) => t.raceId === selectedRaceId)
    for (const p of open?.projects ?? []) {
      lit.add(p.id)
      // VIPER is drawn on MK1, and IM-4 is the Nova-C already in the landing
      // zone. Either way the thing on screen is not the roster id, and that
      // thing is what has to stay lit.
      const shownWith = CARRIED_BY[p.id] ?? SAME_VEHICLE[p.id]
      if (shownWith) lit.add(shownWith)
    }
    return lit
  }, [selectedRaceId, surfaceTrees])

  // The race list that drives the panel. Races with a live DePrize sort first
  // and the rest keep the biggest-field-first order — the more companies are
  // chasing a capability, the more of a race it is. A single unassigned concept
  // (today, only the mass driver) is a capability on the map, not a race, so it
  // stays off this list.
  const races = useMemo<RaceEntry[]>(
    () =>
      [...surfaceTrees]
        .filter((tree) => isCompetitiveRace(tree.projects.length))
        .map((tree) => {
          const priced = marketShowsOdds(tree.goal?.market?.status)
          const leader = priced ? rankedMembers(tree)[0] : undefined
          const leaderOrg = leader ? orgById(dataset, leader.orgId) : undefined
          return {
            raceId: tree.raceId,
            category: tree.category,
            // A declared race has a real title; a leftover type group only has
            // its hardware label.
            label: tree.goal?.title ?? PROJECT_TYPE_LABEL[tree.category],
            count: tree.projects.length,
            leaderName: leaderOrg?.name,
            leaderColor: priced ? orgColor(leaderOrg) : undefined,
            // Two different questions, and the legend needs both. Whether a
            // race SHIPS is a product decision and the same on every chain.
            // Whether you can bet on it *today* is a registry lookup, and it
            // reads the same binding map the panel does, so the dot and the
            // odds it promises cannot disagree.
            onLadder: isLadderGoal(tree.goal?.id),
            tradable: findDePrizeIdForGoal(chainSlug, tree.goal?.id) !== undefined,
            // Only mark an Earth-side venue in the legend when the race has no
            // district on the surface; once it stands on the outlier row, the
            // legend row matches every other sited race.
            venueChip: layout.districts.has(tree.raceId)
              ? undefined
              : earthSideVenue(tree.goal?.id)?.chip,
          }
        })
        .sort((a, b) => {
          const ladder = Number(b.onLadder) - Number(a.onLadder)
          if (ladder) return ladder
          // Ladder rungs stay in prize order. Field size would put Night
          // Shift above First Tracks.
          if (a.onLadder && b.onLadder) {
            const rank = (id: string) =>
              CAPABILITY_LADDER.findIndex((rung) => rung.sharedGoalId === id)
            return rank(a.raceId) - rank(b.raceId)
          }
          return b.count - a.count
        }),
    [surfaceTrees, dataset, chainSlug, layout]
  )

  // What the GLOBE is told is open, which is not always what the panel has
  // open. Opening a race dims every district except its own, and that reads as
  // "look here" — so an Earth-side race with no district on the map should not
  // dim the whole settlement to point at nothing. Once an Earth-side race DOES
  // stand on a district (like Night Shift's outlier row once every entrant has
  // its own model), pass it through so its beacon highlights and the rest of
  // the base dims normally.
  const globeRaceId =
    selectedRaceId &&
    earthSideVenue(selectedRaceId) &&
    !layout.districts.has(selectedRaceId)
      ? null
      : selectedRaceId

  const legendOrgs = useMemo(
    () => dataset.organizations.filter((org) => org.id !== 'unassigned'),
    [dataset.organizations]
  )

  // Timeline-driven marker styling: future projects ghost, achieved solid,
  // delayed/cancelled flagged. Composes on top of the org/type filter.
  const getProjectStyle = useMemo(
    () =>
      (project: Project): MarkerStyle => {
        const st = projectStateAtYear(project, year, atlasNowYear(), raceYears.get(project.id))
        return { opacity: TIME_STATUS_OPACITY[st.status], visible: true }
      },
    [year, raceYears]
  )

  const selectedProject = selectedProjectId ? projectById(dataset, selectedProjectId) : undefined
  const selectedOrg = selectedProject ? orgById(dataset, selectedProject.orgId) : undefined
  const selectedSharedGoals = useMemo(
    () =>
      selectedProject
        ? sharedGoals.filter((g) => selectedProject.sharedGoalIds.includes(g.id))
        : [],
    [sharedGoals, selectedProject]
  )

  const selectedGoal: SharedGoal | undefined = selectedGoalId
    ? sharedGoals.find((g) => g.id === selectedGoalId)
    : undefined
  // A tree selection without a race goal renders the plain tech-tree panel —
  // but once a competitor is picked, the project panel takes over even though
  // the site category is kept (so the site stays focused and its model swaps).
  const selectedTree =
    !selectedGoal && !selectedProjectId && selectedRaceId
      ? trees.find((t) => t.raceId === selectedRaceId)
      : undefined
  const goalCompetitors = useMemo(
    () =>
      selectedGoal
        ? selectedGoal.projectIds
            .map((pid) => projectById(dataset, pid))
            .filter((p): p is Project => Boolean(p))
            .map((p) => ({ project: p, organization: orgById(dataset, p.orgId) }))
        : [],
    [dataset, selectedGoal]
  )

  // The direction of a race district's centre on the globe.
  const siteDir = (raceId: string | undefined) =>
    raceId ? layout.districts.get(raceId) : undefined

  // The plots a race with no district of its own can still be seen from.
  // Water Ice never gets the lander zone. Chang'e-7 has a pad in it, VIPER is
  // drawn on MK1's deck, and IM-4 is the Nova-C already parked there — see
  // standIdsForRace.
  const standDirs = (raceId: string): Vec3[] => {
    const tree = surfaceTrees.find((t) => t.raceId === raceId)
    if (!tree) return []
    return standIdsForRace(
      tree.projects.map((p) => p.id),
      (id) => layout.plots.has(id),
      CARRIED_BY,
      SAME_VEHICLE
    ).map((id) => layout.plots.get(id)!.dir)
  }

  // Fly in close and centred on a specific competitor's own plot. Now that
  // every competitor stands on its own ground this can frame the asset itself
  // rather than the district — which is the point of picking one out of a list
  // of four. Falls back to the district, then to the project's real location.
  const flyToProject = (project: Project, siteRaceId?: string | null) => {
    // A competitor whose hardware is in orbit is framed at its station instead.
    // It keeps its ground lot — a relay service needs a ground segment, and that
    // terminal is real hardware on real regolith — but the satellites are what
    // the program IS, and they are not visible from the wide shot at any
    // altitude that is not a lie (see lib/lunar-atlas/skyplan).
    const stations = SKY_STATIONS[project.id]
    if (stations?.length) {
      const { lat, lon } = stationLatLon(stations[0])
      setFocus({ lat, lon, view: 'sky', heightM: stations[0].altM })
      return
    }
    // A competitor whose pressure shell is UNDER the surface is framed inside
    // its vault instead. Same logic as the orbital case above and for the same
    // reason: it keeps its plot, and the mound, head house and radiator wall on
    // it are real hardware on real regolith — but the habitat itself cannot be
    // seen from any above-ground viewpoint, because four meters of regolith is
    // the entire point of it (see lib/lunar-atlas/subplan).
    const vault = buriedVault(project.id)
    const vaultPlot = vault && layout.plots.get(project.id)
    if (vault && vaultPlot) {
      const ll = vector3ToLatLon(vaultPlot.dir)
      setFocus({
        lat: ll.lat,
        lon: ll.lon,
        view: 'sub',
        sub: {
          subjectDepthM: vault.subjectDepthM,
          eyeDepthM: vault.eyeDepthM,
          standoffM: vault.standoffM,
          axisBearingDeg: vaultAxisBearingDeg(vaultPlot.slot),
        },
      })
      return
    }
    const race = siteRaceId ?? selectedRaceId ?? undefined
    // Always the competitor's own plot, including for a rover — the vehicle
    // lapping the spine is a second, scenery copy of a machine that is also
    // parked on its lot (see the render in MarkerLayer), and the parked one is
    // what a drill-in should frame. Chasing the moving copy used to be the only
    // option, because the lot really was empty; it also meant the camera's
    // subject was somewhere different every time you clicked it.
    // A rider has no plot of its own, and neither does a later flight of a
    // vehicle already standing. VIPER is drawn on MK1's deck; IM-4 is the
    // Nova-C in the landing zone. Without this, picking either out of the
    // Water Ice list found neither a plot nor a district and the camera
    // stayed where it was.
    const plot =
      layout.plots.get(project.id) ??
      layout.plots.get(CARRIED_BY[project.id] ?? '') ??
      layout.plots.get(SAME_VEHICLE[project.id] ?? '')
    const dir =
      plot?.dir ??
      layout.scenery.find((s) => s.project.id === project.id)?.dir ??
      siteDir(race)
    // Nothing of it stands on the base. Its catalogue location is tens of
    // kilometres off the terrain patch, where there is only sky to frame, so
    // keep the base in view and let the panel carry it.
    if (!dir) {
      setFocus(null)
      return
    }
    const ll = vector3ToLatLon(dir)
    // Framed against this machine's own size rather than the ~10 m the hero
    // shot assumes. A district keeps the default, because a district's shot
    // has to hold a whole roster; a single competitor gets framed as itself,
    // which is the difference between looking at Iris and looking at the
    // regolith ten meters above Iris.
    setFocus({
      lat: ll.lat,
      lon: ll.lon,
      view: 'surface',
      subjectM: displaySizeM(project),
    })
  }

  const handleSelectProject = (id: string, opts?: { fromDeepLink?: boolean }) => {
    // Re-clicking the already-selected project is a no-op — the camera is
    // there (or on its way); re-triggering the transition just stutters it.
    if (id === selectedProjectId && !selectedGoalId) return
    const project = projectById(dataset, id)
    if (!project) return

    // The roster this click belongs to. A plain find() takes the first tree
    // that lists the project, and for Starship that is the crewed landing,
    // which switches off the live Touchdown market. A dimmed asset still
    // opens the district it stands in. One the layout kept off that district
    // is selected on its own plot instead.
    const tree = treeForProjectClick(id, surfaceTrees, trees, {
      openRaceId: selectedRaceId,
      fromDeepLink: opts?.fromDeepLink,
      hasDistrict: (raceId) => layout.districts.has(raceId),
    })
    const raceId = tree?.raceId ?? `type:${project.type}`

    if (selectedGoalId) setRaceReturn({ kind: 'goal', id: selectedGoalId })
    else if (selectedRaceId) setRaceReturn({ kind: 'tree', id: selectedRaceId })
    else setRaceReturn(null)

    // Globe clicks on a dimmed asset open that district. Deep links must
    // still open the requested project — `/moonbase/[projectId]` reuses this
    // handler without remounting, so a prior race would otherwise win.
    // Starship's roster is Touchdown, but the colony plants it on the crewed
    // pad, so the district shot would leave the vehicle and select nothing.
    if (
      dimmedClickOpensSite(id, raceId, {
        openRaceId: selectedRaceId,
        fromDeepLink: opts?.fromDeepLink,
        hasDistrict: (districtRaceId) => layout.districts.has(districtRaceId),
        keptOffDistrict: (projectId) => projectId === CREWED_PAD_PROJECT_ID,
      })
    ) {
      // Same as the hovering district pin: fill this cluster, dim the rest,
      // show the race, and frame the site.
      setSelectedRaceId(raceId)
      setSelectedGoalId(tree?.goal?.id ?? null)
      setSelectedProjectId(null)
      flyToSite(raceId)
      replaceMoonbaseQuery({ race: tree?.goal?.id ?? null, year })
      return
    }

    setSelectedGoalId(null)
    setSelectedRaceId(raceId)
    setSelectedProjectId(id)
    flyToProject(project, raceId)
  }

  // Keep ?race= / ?year= in sync with selection without remounting the scene.
  //
  // `pathname` must stay whatever route is mounted. `/moonbase/[projectId]`
  // re-exports this component, but it is still a different page entry, so
  // rewriting the path to `/moonbase` would be a real navigation — shallow is
  // ignored across pages — and would tear down and rebuild the whole r3f scene
  // for anyone who arrived from a competitor deep link. Keeping the dynamic
  // segment (and its `projectId` query key, which Next interpolates back into
  // the path) makes every update a same-page shallow replace.
  const replaceMoonbaseQuery = (patch: { race?: string | null; year?: number | null }) => {
    if (!router.isReady) return
    const next: Record<string, string | string[] | undefined> = {
      ...router.query,
    }
    if (patch.race === null) delete next.race
    else if (patch.race !== undefined) next.race = patch.race
    if (patch.year === null) delete next.year
    else if (patch.year !== undefined) next.year = String(patch.year)
    void router.replace({ pathname: router.pathname, query: next }, undefined, {
      shallow: true,
    })
  }

  // Honor `/moonbase/[projectId]` deep links once the router has the param.
  useEffect(() => {
    if (!router.isReady) return
    const id = router.query.projectId
    if (typeof id !== 'string' || !id) return
    if (!projectById(dataset, id)) return
    handleSelectProject(id, { fromDeepLink: true })
    // Only react to the deep-link param itself; selection handlers stay stable
    // enough for a one-shot open on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.projectId])

  // Honor ?race= / ?year= on the index route.
  useEffect(() => {
    if (!router.isReady) return
    const race = typeof router.query.race === 'string' ? router.query.race : undefined
    if (race && sharedGoalById(dataset, race) && race !== selectedGoalId) {
      handleSelectSharedGoal(race, { skipUrl: true })
    }
    const yearRaw = typeof router.query.year === 'string' ? router.query.year : undefined
    if (yearRaw) {
      const y = Number.parseInt(yearRaw, 10)
      if (Number.isFinite(y) && y >= yearRange.min && y <= yearRange.max && y !== year) {
        setYear(y)
        setPlaying(false)
      }
    }
    // One-shot open from the URL; selection handlers write the URL themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.race, router.query.year])

  // Return from a competitor's project panel to the race/tree list it was
  // opened from.
  const handleBackToRace = () => {
    const r = raceReturn
    setRaceReturn(null)
    if (!r) return
    if (r.kind === 'goal') handleSelectSharedGoal(r.id)
    else handleSelectTree(r.id)
  }

  // Frames a tech-tree site with the three-quarter "hero" surface view so the
  // leading company's asset is legible from a flattering angle — not the
  // top-down birdseye a straight drill-in gives.
  //
  // A race with a district is framed on that district. A race without one is
  // framed on the hardware it can actually be seen on: the midpoint of those
  // plots, so the landing-zone machines Water Ice is won on — Chang'e-7,
  // VIPER on MK1, and the Nova-C that flies IM-4 — all land in the shot
  // instead of the camera picking the first and leaving the others at the
  // edge. No subject size is passed, because this is a roster
  // shot — the same wide framing a district gets — not a drill-in on one
  // machine.
  const flyToSite = (raceId: string) => {
    const dirs = standDirs(raceId)
    const dir =
      siteDir(raceId) ??
      (dirs.length ? centroidDirection(dirs.map((d) => vector3ToLatLon(d))) : undefined)
    if (!dir) return
    const ll = vector3ToLatLon(dir)
    setFocus({ lat: ll.lat, lon: ll.lon, view: 'surface' })
  }

  // Clicking a site opens its tech tree: the prediction-market race view when
  // one is declared, otherwise the plain category listing.
  const handleSelectTree = (raceId: string) => {
    if (raceId === selectedRaceId && !selectedProjectId) return
    const tree = trees.find((t) => t.raceId === raceId)
    if (!tree) return
    setSelectedProjectId(null)
    setSelectedGoalId(tree.goal?.id ?? null)
    setSelectedRaceId(raceId)
    flyToSite(raceId)
    replaceMoonbaseQuery({
      race: tree.goal?.id ?? null,
      year,
    })
  }

  // Opening a goal directly (from a ProjectPanel link, race zone, or ?race=)
  // also highlights its category's site when it has one.
  const handleSelectSharedGoal = (goalId: string, opts?: { skipUrl?: boolean }) => {
    if (goalId === selectedGoalId && !selectedProjectId) return
    const g = dataset.sharedGoals.find((x) => x.id === goalId)
    setSelectedProjectId(null)
    setSelectedGoalId(goalId)
    // A goal IS a race now, so its id is the race key — no category detour.
    setSelectedRaceId(g ? g.id : null)
    if (g && (siteDir(g.id) || standDirs(g.id).length)) {
      // District races frame their own ground. A race standing in someone
      // else's district — Water Ice — frames that hardware instead. The
      // legend reaches this through handleSelectTree; a ?race= link and the
      // project panel reach it here, and the two have to land in the same
      // place.
      flyToSite(g.id)
    } else if (g?.location) {
      // A race with no ground on the base (the crewed landing) has only a
      // catalogue location far off the terrain patch. Hold the base view.
      setFocus(null)
    }
    if (!opts?.skipUrl) replaceMoonbaseQuery({ race: goalId, year })
  }

  // Backing out of a selection returns to the South Pole overview (home),
  // not the full-globe view — that is where the user was working.
  const clearSelection = () => {
    setSelectedProjectId(null)
    setSelectedGoalId(null)
    setSelectedRaceId(null)
    setRaceReturn(null)
    setFocus(null)
    replaceMoonbaseQuery({ race: null, year })
  }

  // Clicking the lunar surface or empty space backs out of whichever panel
  // is open. Without a selection it does nothing — it must not yank the
  // camera away from a hotspot the user chose.
  const handleBackgroundClick = () => {
    if (selectedProjectId || selectedGoalId || selectedRaceId) clearSelection()
  }

  // Pressing the open race again closes it, which is what a list of eight rows
  // wants — otherwise the only way back to the whole colony is to click the
  // regolith, and nothing says so.
  const handleToggleRace = (raceId: string) => {
    if (raceId === selectedRaceId) clearSelection()
    else handleSelectTree(raceId)
  }

  const toggleOrg = (id: string) =>
    setSelectedOrgIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  const clearFilters = () => setSelectedOrgIds([])

  return (
    <>
      <Head
        title={selectedProject ? `${selectedProject.name} · Moon Base Zero` : 'Moon Base Zero'}
        description={
          selectedProject?.summary.slice(0, 160) ??
          "An interactive simulation of the mission-critical tech for a permanent lunar base."
        }
      />
      {/* Only the 4rem top nav is subtracted: ProjectBanner lists /moonbase as
          a fullscreen route and never renders here, so reserving its 4rem too
          would leave a dead band under the year slider. */}
      <div className="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-[#03040a]">
        <MoonGlobeLazy
          posterOnLowPower
          focus={focus}
          trees={sitedTrees}
          organizations={dataset.organizations}
          selectedRaceId={globeRaceId}
          selectedProject={selectedProject ?? null}
          hoveredRaceId={hoveredRaceId}
          litProjectIds={litProjectIds}
          onSelectTree={handleSelectTree}
          onSelectProject={handleSelectProject}
          onHoverTree={setHoveredRaceId}
          getProjectStyle={getProjectStyle}
          layout={layout}
          onBackgroundClick={handleBackgroundClick}
          cinematic={cinematic}
        />

        {/* The one control that survives cinematic mode, since it is the only
            way back out of it besides Escape. Bottom right, where nothing else
            lives, and sized down to a corner mark so it costs the frame almost
            nothing while it's the only thing in it. */}
        <button
          type="button"
          onClick={() => setCinematic((on) => !on)}
          title={
            cinematic ? 'Show the map furniture again (Esc)' : 'Hide all panels, pins and labels'
          }
          aria-pressed={cinematic}
          className={`absolute bottom-4 right-4 z-30 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors ${
            cinematic
              ? 'border-white/10 bg-black/30 text-white/40 hover:border-white/25 hover:text-white/80'
              : 'border-white/10 bg-black/40 text-white/60 hover:border-white/25 hover:text-white'
          }`}
        >
          <CameraIcon className="h-3.5 w-3.5" />
          {cinematic ? 'Exit' : 'Clean view'}
        </button>

        {/* Overlay HUD */}
        <div
          className={`pointer-events-none absolute inset-0 flex flex-col transition-opacity duration-300 ${
            cinematic ? 'opacity-0' : 'opacity-100'
          }`}
          // Faded out AND taken out of the tree for input, so a hidden Legend
          // can't still swallow a drag meant for the globe underneath it.
          aria-hidden={cinematic}
          style={cinematic ? { visibility: 'hidden' } : undefined}
        >
          <IntroStrip panelOpen={Boolean(selectedGoal || selectedTree || selectedProject)} />
          {/* The name card and the open detail panel stack on the left. The
              race legend stays on the right, so opening a race never covers
              it. On mobile they still stack, and the detail panel leaves this
              column to become the bottom sheet (see below). */}
          <div className="flex min-h-0 flex-1 flex-col justify-start gap-3 p-4 sm:flex-row sm:items-stretch sm:justify-between sm:gap-4 sm:p-6">
            <div className="flex w-full min-w-0 flex-col gap-3 sm:w-96 sm:max-w-[calc(100%-18rem)] sm:shrink-0">
              {/* Once a panel is open the visitor has found their way in, so
                  the intro gives its room back to the panel: name plus a
                  small tour link. */}
              {selectedGoal || selectedTree || selectedProject ? (
                <div className="pointer-events-auto flex w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <GlobeAltIcon className="h-4 w-4 text-cyan-300" />
                    <h1 className="text-sm font-semibold text-white">Moon Base Zero</h1>
                  </div>
                  <Link
                    href="/moonbase/tour#power"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    <PlayIcon className="h-3.5 w-3.5" />
                    Take the tour
                  </Link>
                </div>
              ) : (
              <div className="pointer-events-auto w-full shrink-0 rounded-2xl border border-white/10 bg-black/40 px-5 py-4 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <GlobeAltIcon className="h-5 w-5 text-cyan-300" />
                    <h1 className="text-lg font-semibold text-white">Moon Base Zero</h1>
                  </div>
                  {/* Visitors kept asking "is it a game or what?". Say what it is
                      and what to do in two plain sentences, then make the tour
                      the obvious first move instead of a footnote link. */}
                  <p className="mt-1.5 text-sm leading-relaxed text-white/70">
                    A 3D model of a future Moon base, built from the real hardware companies are
                    racing to land. Each site is a race you can follow and predict.
                  </p>
                  <Link
                    href="/moonbase/tour#power"
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-300 px-4 py-2.5 text-sm font-bold text-black shadow-[0_0_24px_rgba(103,232,249,0.35)] transition hover:bg-cyan-200"
                  >
                    <PlayIcon className="h-4 w-4" />
                    Take the tour
                  </Link>
                  <p className="mt-2 text-center text-xs text-white/45">
                    or pick one from the Races list to explore it
                  </p>
                  <Link
                    href="/moonbase/mine"
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:border-cyan-300/60 hover:text-cyan-200"
                  >
                    <WrenchScrewdriverIcon className="h-4 w-4" />
                    Build your own base
                  </Link>
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <ScoreBoard limit={3} initialBoard="all" />
                    <Link
                      href="/moonbase/leaderboard"
                      className="mt-1 block text-center text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                    >
                      See the leaderboard
                    </Link>
                  </div>
                </div>
              )}

              {/* Detail panel sits under the name card on desktop and fills the
                  column down to the timeline. On mobile it is taken out of the
                  column and docked as a bottom sheet. One panel at a time —
                  race view wins. */}
              {(selectedGoal || selectedTree || selectedProject) && !cinematic && (
                <div className="pointer-events-none absolute inset-x-4 bottom-40 z-20 h-[55vh] sm:static sm:inset-auto sm:z-auto sm:h-auto sm:min-h-0 sm:flex-1 sm:overflow-hidden">
                  <div className="flex h-full min-h-0 flex-col gap-2">
                    <div className="min-h-0 flex-1">
                      {selectedGoal ? (
                        <SharedGoalPanel
                          goal={selectedGoal}
                          competitors={goalCompetitors}
                          onClose={clearSelection}
                          onSelectProject={handleSelectProject}
                          deprizeId={liveOdds.deprizeId}
                          chainSlug={chainSlug}
                          prizePoolLabel={prizePoolLabel}
                          prizePoolLoading={
                            liveOdds.jbProjectId !== undefined && isLoadingPrizePool
                          }
                          chain={chain}
                          account={account}
                          marketAddress={liveOdds.marketAddress}
                          numOutcomes={liveOdds.numOutcomes}
                          outcomes={liveOdds.outcomes}
                          payoutPending={payoutPending}
                          oddsLoading={liveOdds.loading}
                          tradingHalted={liveOdds.tradingHalted}
                          resolved={liveOdds.resolved}
                          winningIndex={liveOdds.winningIndex}
                          isRefundVector={liveOdds.isRefundVector}
                          payoutDen={liveOdds.payoutDen}
                          payoutNums={liveOdds.payoutNums}
                          jbProjectId={liveOdds.jbProjectId}
                          refreshNonce={refreshNonce}
                          onDone={handleRaceMarketDone}
                        />
                      ) : selectedTree ? (
                        <TechTreePanel
                          tree={selectedTree}
                          organizations={dataset.organizations}
                          onClose={clearSelection}
                          onSelectProject={handleSelectProject}
                        />
                      ) : selectedProject ? (
                        <ProjectPanel
                          project={selectedProject}
                          organization={selectedOrg}
                          sharedGoals={selectedSharedGoals}
                          onClose={clearSelection}
                          onFocusRegion={flyToProject}
                          onSelectSharedGoal={handleSelectSharedGoal}
                          onBack={raceReturn ? handleBackToRace : undefined}
                          betGoal={
                            oddsGoalId ? sharedGoals.find((g) => g.id === oddsGoalId) : undefined
                          }
                          chainSlug={chainSlug}
                          chain={chain}
                          account={account}
                          deprizeId={liveOdds.deprizeId}
                          marketAddress={liveOdds.marketAddress}
                          numOutcomes={liveOdds.numOutcomes}
                          outcomes={liveOdds.outcomes}
                          payoutPending={payoutPending}
                          tradingHalted={liveOdds.tradingHalted}
                          resolved={liveOdds.resolved}
                          winningIndex={liveOdds.winningIndex}
                          isRefundVector={liveOdds.isRefundVector}
                          payoutDen={liveOdds.payoutDen}
                          payoutNums={liveOdds.payoutNums}
                          onDone={handleRaceMarketDone}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="w-full shrink-0 sm:w-64 sm:self-start">
              <Legend
                races={races}
                selectedRace={selectedRaceId}
                onSelectRace={handleToggleRace}
                onHoverRace={setHoveredRaceId}
                organizations={legendOrgs}
                selectedOrgIds={selectedOrgIds}
                onToggleOrg={toggleOrg}
                onClear={clearFilters}
                projects={dataset.projects}
              />
            </div>
          </div>

          {/* Bottom controls: timeline scrubber */}
          <div className="flex flex-col items-center gap-3 px-4 pb-6">
            <TimelineScrubber
              minYear={yearRange.min}
              maxYear={yearRange.max}
              year={year}
              onChange={(y) => {
                setYear(y)
                setPlaying(false)
                replaceMoonbaseQuery({
                  race: selectedGoalId,
                  year: y,
                })
              }}
              playing={playing}
              onTogglePlay={() => setPlaying((p) => !p)}
              histogram={histogram}
              nowYear={atlasNowYear()}
            />
          </div>
        </div>
      </div>
    </>
  )
}
