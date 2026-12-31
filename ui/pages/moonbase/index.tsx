import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'
import { useRouter } from 'next/router'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CAPABILITY_LADDER, isLadderGoal } from '@/lib/deprize/capabilityLadder'
import {
  findDePrizeIdForGoal,
  isCompetitiveRace,
  isDePrizeGoalMarketBound,
} from '@/lib/deprize/competitions'
import { UNIT } from '@/lib/deprize/constants'
import { fmtPrizeEth } from '@/lib/deprize/format'
import { mergeLiveMarketInto } from '@/lib/deprize/goal-market'
import { useDePrizeGoalOdds } from '@/lib/deprize/useDePrizeGoalOdds'
import { readLadderStandings, type LadderStandings } from '@/lib/home/readLadderStandings'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { SEED_ATLAS } from '@/lib/lunar-atlas'
import { BEST_SIDE_DEG, crewedPadOf } from '@/lib/lunar-atlas/baseplan'
import { NOTHING_COVERED, clearOf, coveredBy, type Covered } from '@/lib/lunar-atlas/clearView'
import { racePlan, raceShot, useSitedColony } from '@/lib/lunar-atlas/colonyLayout'
import { PROJECT_TYPE_LABEL, TIME_STATUS_OPACITY, earthSideVenue } from '@/lib/lunar-atlas/display'
import { centroidDirection, vector3ToLatLon } from '@/lib/lunar-atlas/geo'
import type { Vec3 } from '@/lib/lunar-atlas/geo'
import {
  atlasNowYear,
  buildTechTrees,
  datasetYearRange,
  dimmedClickOpensSite,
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
import type { Project, SharedGoal } from '@/lib/lunar-atlas/types'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import PrintHead from '@/components/home/citizen/PrintHead'
import Head from '@/components/layout/Head'
import type { MarkerStyle } from '@/components/lunar-atlas/MarkerLayer'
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
import b from '@/components/moonbase/BasePanel.module.css'
import MorePanel from '@/components/moonbase/MorePanel'
import RaceTabs from '@/components/moonbase/RaceTabs'
import StartPanel, { type RaceEntry } from '@/components/moonbase/StartPanel'

// How much of a phone's height an open race takes, in vh. The rest is its machines.
const SHEET_VH = 58

type MoonBaseZeroProps = {
  /** Who the prize markets favor, read on the server. The machine pages come without it. */
  standings?: LadderStandings
}

export default function MoonBaseZeroIndex({ standings }: MoonBaseZeroProps) {
  const router = useRouter()
  const dataset = SEED_ATLAS
  const { selectedChain: chain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address

  const [focus, setFocus] = useState<GlobeFocus>(null)
  // Selection is layered: a race opens its panel, and a team tapped there or in the scene is
  // picked without leaving it. `details` turns the panel over to that one machine. Keyed by
  // TechTree.raceId — a goal id for a declared race, `type:<category>` for surface hardware
  // with no race.
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null)
  const [details, setDetails] = useState(false)
  // The list behind "More": the races without a prize, one company, building your own.
  const [moreOpen, setMoreOpen] = useState(false)
  const [hoveredRaceId, setHoveredRaceId] = useState<string | null>(null)
  // Show one company's machines and nobody else's.
  const [orgId, setOrgId] = useState<string | null>(null)

  // What the timeline is allowed to talk about.
  //
  // A project the base cannot show — nothing placed for it and no model ever
  // authored — has no hardware anywhere in the scene. Counting it puts a bar on
  // the year slider's calendar for something the user then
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
  // False for the still that phones get until they ask for 3D, and until that is known.
  const [live, setLive] = useState(false)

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

  // What arrives at the Moon in a given year, on the same rule the markers use: landings,
  // not contracts signed and not what was once hoped for. Milestones that failed, or whose
  // date has slipped by, count at the year they can honestly be shown rather than the year
  // they were promised.
  const arrivals = useMemo(() => {
    const now = atlasNowYear()
    const byYear = new Map<number, YearArrival[]>()
    const add = (y: number, arrival: YearArrival) => {
      const at = Math.floor(y)
      const bucket = byYear.get(at)
      if (bucket) bucket.push(arrival)
      else byYear.set(at, [arrival])
    }
    for (const p of timelineProjects) {
      let dated = false
      for (const m of p.milestones) {
        const y = milestoneArrivalYear(m, now)
        if (y == null) continue
        dated = true
        add(y, { projectId: p.id, project: p.name, milestone: m.title })
      }
      if (dated) continue
      // Undated entrant: counted in the year its race expects the field, and never named as
      // a landing, because the date is the race's and not this project's.
      const race = raceYears.get(p.id)
      if (race != null) add(race, { projectId: p.id, project: p.name })
    }
    return byYear
  }, [timelineProjects, raceYears])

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

  // Mount one DePrize market — the open race, or for a machine shown without one, the first
  // race it runs in.
  const oddsGoalId = useMemo(() => {
    if (selectedGoalId) return selectedGoalId
    const project = selectedProjectId ? projectById(dataset, selectedProjectId) : undefined
    return project?.sharedGoalIds.find((id) => {
      const goal = sharedGoalById(dataset, id)
      return !!goal && isCompetitiveRace(goal.projectIds.length)
    })
  }, [selectedGoalId, selectedProjectId, dataset])

  const liveOdds = useDePrizeGoalOdds(chain, oddsGoalId, userAddress)
  const {
    totalFunding,
    balanceWei,
    isLoading: isLoadingPrizePool,
  } = useTotalFunding(liveOdds.jbProjectId, chain)
  // The total is zero after a failed read too. Then the panel leaves the prize out.
  const prizePoolLabel =
    liveOdds.jbProjectId !== undefined && !isLoadingPrizePool && balanceWei !== null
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

  // One district per race. Live odds for the open race flow in via sharedGoals. Shared plot
  // and district positions so markers, models, roads and camera focus all agree on where each
  // competitor stands. Never filtered: showing one company hides the other machines where
  // they stand (getProjectStyle) and doesn't move the base around.
  const { trees, surfaceTrees, layout, sitedTrees } = useSitedColony(dataset.projects, sharedGoals)

  // Which competitors stay lit while a race is open.
  //
  // Selecting a race dims every district but its own, and a race's field is not always
  // all on its own ground. Two of Water Ice's rovers are, but Chang'e-7 stands in
  // Touchdown's lander row, VIPER beside the MK1 there, and IM-4 is the Nova-C in the
  // same row.
  //
  // So light a race's members wherever they happen to stand, plus whoever is
  // carrying them and whichever vehicle they share. VIPER is drawn with MK1, so MK1 is
  // what has to stay lit for the rover to be visible.
  const litProjectIds = useMemo(() => {
    const lit = new Set<string>()
    if (!selectedRaceId) return lit
    const open = surfaceTrees.find((t) => t.raceId === selectedRaceId)
    for (const p of open?.projects ?? []) {
      lit.add(p.id)
      // The thing on screen is not always the roster id, and the thing on screen is
      // what has to stay lit.
      const shownWith = CARRIED_BY[p.id] ?? SAME_VEHICLE[p.id]
      if (shownWith) lit.add(shownWith)
    }
    return lit
  }, [selectedRaceId, surfaceTrees])

  // Every race on the base: the four with a prize in their order, then the rest, biggest
  // field first. A single unassigned concept (today, only the mass driver) is a capability on
  // the map, not a race, so it stays off this list. Read off the unfiltered atlas, so that
  // showing one company doesn't empty the list of races.
  const races = useMemo<RaceEntry[]>(() => {
    const rung = (id: string) => CAPABILITY_LADDER.findIndex((r) => r.sharedGoalId === id)
    return dataset.sharedGoals
      .filter((goal) => isCompetitiveRace(goal.projectIds.length))
      .map((goal) => {
        const key = CAPABILITY_LADDER[rung(goal.id)]?.key
        const open = findDePrizeIdForGoal(chainSlug, goal.id) !== undefined
        return {
          raceId: goal.id,
          title: goal.title,
          teams: goal.projectIds.length,
          onLadder: isLadderGoal(goal.id),
          open,
          // The server reads the Arbitrum markets. On any other chain they are someone else's.
          leader:
            open && key && chainSlug === 'arbitrum' ? standings?.[key].leaders?.[0] : undefined,
        }
      })
      .sort((a, z) => {
        if (a.onLadder !== z.onLadder) return a.onLadder ? -1 : 1
        return a.onLadder ? rung(a.raceId) - rung(z.raceId) : z.teams - a.teams
      })
  }, [dataset, chainSlug, standings])

  // What the GLOBE is told is open, which is not always what the panel has
  // open. Opening a race dims every district except its own, and that reads as
  // "look here" — so an Earth-side race with no district on the map should not
  // dim the whole settlement to point at nothing. Once an Earth-side race DOES
  // stand on a district (like Night Shift's outlier row once every entrant has
  // its own model), pass it through so its beacon highlights and the rest of
  // the base dims normally.
  const globeRaceId =
    selectedRaceId && earthSideVenue(selectedRaceId) && !layout.districts.has(selectedRaceId)
      ? null
      : selectedRaceId

  // Companies with something on the base to show.
  const companies = useMemo(() => {
    const present = new Set(timelineProjects.map((p) => p.orgId))
    return dataset.organizations
      .filter((org) => org.id !== 'unassigned' && present.has(org.id))
      .sort((a, z) => a.name.localeCompare(z.name))
  }, [dataset.organizations, timelineProjects])

  // Timeline-driven marker styling: future projects ghost, achieved solid,
  // delayed/cancelled flagged. One company at a time hides everyone else's.
  const getProjectStyle = useMemo(
    () =>
      (project: Project): MarkerStyle => {
        const st = projectStateAtYear(project, year, atlasNowYear(), raceYears.get(project.id))
        return {
          opacity: TIME_STATUS_OPACITY[st.status],
          visible: !orgId || project.orgId === orgId,
        }
      },
    [year, raceYears, orgId]
  )

  const selectedProject = selectedProjectId ? projectById(dataset, selectedProjectId) : undefined
  const selectedOrg = selectedProject ? orgById(dataset, selectedProject.orgId) : undefined
  // A goal with one lone study in it is not a race anyone is running.
  const selectedSharedGoals = useMemo(
    () =>
      selectedProject
        ? sharedGoals.filter(
            (g) =>
              selectedProject.sharedGoalIds.includes(g.id) && isCompetitiveRace(g.projectIds.length)
          )
        : [],
    [sharedGoals, selectedProject]
  )

  const selectedGoal: SharedGoal | undefined = selectedGoalId
    ? sharedGoals.find((g) => g.id === selectedGoalId)
    : undefined
  // A site without a race renders the plain list of its machines, until one is picked.
  const selectedTree =
    !selectedGoal && !selectedProjectId && selectedRaceId
      ? trees.find((t) => t.raceId === selectedRaceId)
      : undefined
  // Front-runner first once the market is live; ties and teams without odds keep their order.
  // The priors on a planned race are not a ranking.
  const goalCompetitors = useMemo(() => {
    if (!selectedGoal) return []
    const odds =
      isDePrizeGoalMarketBound(chainSlug, selectedGoal.id) &&
      marketShowsOdds(selectedGoal.market?.status)
        ? selectedGoal.market?.impliedOdds
        : undefined
    return selectedGoal.projectIds
      .map((pid) => projectById(dataset, pid))
      .filter((p): p is Project => Boolean(p))
      .map((p) => ({ project: p, organization: orgById(dataset, p.orgId) }))
      .sort((a, z) => (odds?.[z.project.id] ?? -1) - (odds?.[a.project.id] ?? -1))
  }, [dataset, selectedGoal, chainSlug])

  const machineOpen = Boolean(selectedProject && (details || !selectedGoal))
  const view: 'start' | 'more' | 'race' | 'machine' = machineOpen
    ? 'machine'
    : selectedGoal || selectedTree
    ? 'race'
    : moreOpen
    ? 'more'
    : 'start'

  // How much of the scene the panel lies over, for the camera, the signs and the still.
  const sceneRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  // Null until it has been measured: the stylesheet has a close guess for the first look.
  const [covered, setCovered] = useState<Covered | null>(null)
  // `opening` is for a camera that sets off before the panel has changed: on a phone a race
  // opens a taller sheet than the start does.
  const measure = (opening = false) => {
    const scene = sceneRef.current?.getBoundingClientRect()
    const panel = panelRef.current?.getBoundingClientRect()
    if (!scene || !panel) return { view: { width: 0, height: 0 }, covered: NOTHING_COVERED }
    const bottomSheet = !window.matchMedia('(min-width: 768px)').matches
    const top = panel.top - scene.top
    return {
      view: { width: scene.width, height: scene.height },
      covered: coveredBy(scene, {
        right: panel.right - scene.left,
        top: opening ? scene.height - (window.innerHeight * SHEET_VH) / 100 : top,
        bottomSheet,
      }),
    }
  }
  useEffect(() => {
    const panel = panelRef.current
    const scene = sceneRef.current
    if (!panel || !scene) return
    const read = () =>
      setCovered((was) => {
        const now = measure().covered
        return was?.left === now.left && was.bottom === now.bottom ? was : now
      })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(panel)
    observer.observe(scene)
    return () => observer.disconnect()
  }, [])

  // The direction of a race district's centre on the globe.
  const siteDir = (raceId: string | undefined) =>
    raceId ? layout.districts.get(raceId) : undefined

  // The plots a race with no district of its own can still be seen from: see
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
    const race = siteRaceId ?? selectedRaceId ?? undefined
    // Always the competitor's own plot, including for a rover — the vehicle
    // lapping the spine is a second, scenery copy of a machine that is also
    // parked on its lot (see the render in MarkerLayer), and the parked one is
    // what a drill-in should frame. Chasing the moving copy used to be the only
    // option, because the lot really was empty; it also meant the camera's
    // subject was somewhere different every time you clicked it.
    // A rider has no plot of its own, and neither does a later flight of a
    // vehicle already standing. VIPER is drawn beside MK1; IM-4 is the Nova-C on the
    // landing ground.
    const plot =
      layout.plots.get(project.id) ??
      layout.plots.get(CARRIED_BY[project.id] ?? '') ??
      layout.plots.get(SAME_VEHICLE[project.id] ?? '')
    const dir =
      plot?.dir ?? layout.scenery.find((s) => s.project.id === project.id)?.dir ?? siteDir(race)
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
      // A phone leaves the scene a small window, so stand back until the machine fits in it.
      subjectM: displaySizeM(project) / (1 - measure(true).covered.bottom),
      fromDeg: race ? racePlan(race, layout)?.viewFromDeg : undefined,
    })
  }

  // A machine tapped in the scene or in a company's list, or opened by its own address. It
  // opens the race it runs in with that team picked, so the next step is always the same.
  const handleSelectProject = (id: string, opts?: { fromDeepLink?: boolean }) => {
    // Re-clicking the already-selected project is a no-op — the camera is
    // there (or on its way); re-triggering the transition just stutters it.
    if (id === selectedProjectId && !opts?.fromDeepLink) return
    const project = projectById(dataset, id)
    if (!project) return

    // The roster this click belongs to. A plain find() takes the first tree
    // that lists the project, and for Starship that is the crewed landing,
    // which switches off the live Touchdown market. A dimmed asset still
    // opens the district it stands in. One the layout kept off that district
    // is selected on its own plot instead. Of two races that both have ground,
    // it belongs to the one that stands it there.
    const owner = layout.plots.get(id)?.raceId
    const tree = treeForProjectClick(id, surfaceTrees, trees, {
      openRaceId: selectedRaceId,
      fromDeepLink: opts?.fromDeepLink,
      hasDistrict: (raceId) => layout.districts.has(raceId) && (!owner || owner === raceId),
    })
    const raceId = tree?.raceId ?? `type:${project.type}`
    // Without a race, or as the only study in one, a machine has just its own panel.
    const goal = tree?.goal
    const goalId =
      goal && isCompetitiveRace(goal.projectIds.length) && goal.projectIds.includes(id)
        ? goal.id
        : null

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
        keptOffDistrict: (projectId) => Boolean(crewedPadOf(projectId)),
      })
    ) {
      // Same as the hovering district pin: fill this cluster, dim the rest,
      // show the race, and frame the site.
      handleSelectTree(raceId)
      return
    }

    setMoreOpen(false)
    setOrgId(null)
    setSelectedGoalId(goalId)
    setSelectedRaceId(raceId)
    setSelectedProjectId(id)
    setDetails(!goalId || Boolean(opts?.fromDeepLink))
    flyToProject(project, raceId)
    // The address of a machine already says what is open.
    if (!opts?.fromDeepLink) replaceMoonbaseQuery({ race: goalId, year })
  }

  // A team tapped in the open race, or walked to from the one beside it. Null goes back to
  // the whole line-up.
  const handlePick = (id: string | null) => {
    setSelectedProjectId(id)
    const project = id ? projectById(dataset, id) : undefined
    if (project) flyToProject(project)
    else if (selectedRaceId) flyToSite(selectedRaceId)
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

  // Frames a tech-tree site with the three-quarter "hero" surface view so the
  // leading company's asset is legible from a flattering angle — not the
  // top-down birdseye a straight drill-in gives.
  //
  // A race with a district is framed on that district. A race without one is
  // framed on the hardware it can actually be seen on: the midpoint of those
  // plots, so they all land in the shot instead of the camera picking the first and
  // leaving the others at the edge. No subject size is passed, because this is a roster
  // shot, not a drill-in on one machine; where it stands and aims is raceShot's.
  const flyToSite = (raceId: string) => {
    const { view: scene, covered: panel } = measure(true)
    const shot = raceShot(raceId, layout, dataset.projects, clearOf(scene, panel))
    if (shot) {
      setFocus(shot)
      return
    }
    const dirs = standDirs(raceId)
    if (!dirs.length) return
    const ll = vector3ToLatLon(centroidDirection(dirs.map((d) => vector3ToLatLon(d))))
    setFocus({ lat: ll.lat, lon: ll.lon, view: 'surface', fromDeg: BEST_SIDE_DEG })
  }

  // Clicking a site opens its tech tree: the prediction-market race view when
  // one is declared, otherwise the plain category listing.
  const handleSelectTree = (raceId: string) => {
    if (raceId === selectedRaceId && !selectedProjectId) return
    const tree = trees.find((t) => t.raceId === raceId)
    if (!tree) return
    setMoreOpen(false)
    setOrgId(null)
    setDetails(false)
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
    setMoreOpen(false)
    setOrgId(null)
    setDetails(false)
    setSelectedProjectId(null)
    setSelectedGoalId(goalId)
    // A goal IS a race now, so its id is the race key — no category detour.
    setSelectedRaceId(g ? g.id : null)
    if (g && (siteDir(g.id) || standDirs(g.id).length)) {
      // A beacon reaches this through handleSelectTree; the list, a ?race= link and the
      // machine panel reach it here, and the two have to land in the same place.
      flyToSite(g.id)
    } else if (g?.location) {
      // A race with no ground on the base has only a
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
    setDetails(false)
    setMoreOpen(false)
    setOrgId(null)
    setFocus(null)
    if (router.query.race !== undefined) replaceMoonbaseQuery({ race: null, year })
  }

  const openMore = () => {
    clearSelection()
    setMoreOpen(true)
  }

  // One step back: a machine to its race, a picked team to the line-up, a race to the start.
  // Escape and a click on bare ground both do this, so a stray tap never costs more than one
  // step.
  const stepBack = () => {
    if (machineOpen && selectedGoal) setDetails(false)
    else if (machineOpen && selectedRaceId && trees.some((t) => t.raceId === selectedRaceId))
      handleSelectTree(selectedRaceId)
    else if (selectedProjectId) handlePick(null)
    else if (view !== 'start') clearSelection()
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    if (cinematic) {
      setCinematic(false)
      return
    }
    // A window on top of the base closes itself, and a menu elsewhere on the page is not ours.
    if (document.querySelector('[data-prize-dialog], [role="dialog"]')) return
    const at = document.activeElement
    if (at && at !== document.body && !sceneRef.current?.contains(at)) return
    stepBack()
  }
  const onKey = useRef(handleKeyDown)
  onKey.current = handleKeyDown
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  // Opening something removes the button that was pressed. Keep the keyboard in the panel
  // instead of sending it back to the top of the page, but never take focus on load.
  const panelKey = `${view}:${selectedRaceId ?? ''}`
  const interacted = useRef(false)
  const lastPanelKey = useRef(panelKey)
  useEffect(() => {
    if (lastPanelKey.current === panelKey) return
    lastPanelKey.current = panelKey
    setHoveredRaceId(null)
    if (interacted.current && document.activeElement === document.body)
      panelRef.current?.focus({ preventScroll: true })
  }, [panelKey])

  const inTheWay = cinematic ? NOTHING_COVERED : covered
  const rank = goalCompetitors.findIndex((c) => c.project.id === selectedProjectId)
  const market = {
    chain,
    chainSlug,
    account,
    deprizeId: liveOdds.deprizeId,
    marketAddress: liveOdds.marketAddress,
    numOutcomes: liveOdds.numOutcomes,
    outcomes: liveOdds.outcomes,
    payoutPending,
    tradingHalted: liveOdds.tradingHalted,
    resolved: liveOdds.resolved,
    winningIndex: liveOdds.winningIndex,
    isRefundVector: liveOdds.isRefundVector,
    payoutDen: liveOdds.payoutDen,
    payoutNums: liveOdds.payoutNums,
    onDone: handleRaceMarketDone,
  }

  return (
    <>
      <PrintHead />
      <Head
        title={selectedProject ? `${selectedProject.name} · Moon Base Zero` : 'Moon Base Zero'}
        description={
          selectedProject?.summary.slice(0, 160) ??
          'Explore a Moon base in 3D, built from the machines real teams are racing to land, and predict who gets there first.'
        }
      />
      {/* Only the 4rem top nav is subtracted: ProjectBanner lists /moonbase as
          a fullscreen route and never renders here, so reserving its 4rem too
          would leave a dead band under the year slider. */}
      <div
        ref={sceneRef}
        className={`${home.root} ${b.page}`}
        style={{
          ['--sheet' as string]: `${SHEET_VH}vh`,
          ...(inTheWay && {
            ['--covered-left' as string]: `${inTheWay.left * 100}%`,
            ['--covered-bottom' as string]: `${inTheWay.bottom * 100}%`,
          }),
        }}
        onPointerDownCapture={() => (interacted.current = true)}
        onKeyDownCapture={() => (interacted.current = true)}
      >
        <div className={b.scene}>
          <MoonGlobeLazy
            posterOnLowPower
            onLiveChange={setLive}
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
            onBackgroundClick={() => (selectedRaceId || selectedProjectId) && stepBack()}
            cinematic={cinematic}
            covered={inTheWay ?? NOTHING_COVERED}
          />
        </div>

        {/* Hidden AND out of reach, so it can't swallow a drag meant for the base. */}
        <div className={b.hud} data-view={view} data-hidden={cinematic} aria-hidden={cinematic}>
          <section
            ref={panelRef}
            className={b.panel}
            data-view={view}
            tabIndex={-1}
            aria-label="Races and predictions"
          >
            {view !== 'start' && (
              <>
                <h1 className="sr-only">Moon Base Zero</h1>
                <RaceTabs
                  raceId={selectedGoalId}
                  onSelect={handleSelectSharedGoal}
                  onMore={openMore}
                />
              </>
            )}
            <div key={panelKey} className={`${b.view} ${b.enter}`}>
              {view === 'start' ? (
                <StartPanel
                  races={races}
                  onSelect={handleSelectSharedGoal}
                  onHover={setHoveredRaceId}
                  onMore={openMore}
                />
              ) : view === 'more' ? (
                <MorePanel
                  races={races}
                  onSelect={handleSelectSharedGoal}
                  onHover={setHoveredRaceId}
                  organizations={companies}
                  projects={timelineProjects}
                  orgId={orgId}
                  onOrg={setOrgId}
                  onSelectProject={handleSelectProject}
                  onClose={clearSelection}
                />
              ) : machineOpen && selectedProject ? (
                <ProjectPanel
                  {...market}
                  project={selectedProject}
                  organization={selectedOrg}
                  sharedGoals={selectedSharedGoals}
                  onClose={clearSelection}
                  onFocusRegion={flyToProject}
                  onSelectSharedGoal={handleSelectSharedGoal}
                  onBack={
                    selectedGoal
                      ? () => setDetails(false)
                      : trees.some((t) => t.raceId === selectedRaceId)
                      ? stepBack
                      : undefined
                  }
                  walk={
                    rank >= 0
                      ? {
                          at: rank + 1,
                          of: goalCompetitors.length,
                          onStep: (by) => {
                            const next =
                              (rank + by + goalCompetitors.length) % goalCompetitors.length
                            handlePick(goalCompetitors[next].project.id)
                          },
                        }
                      : undefined
                  }
                  betGoal={oddsGoalId ? sharedGoals.find((g) => g.id === oddsGoalId) : undefined}
                />
              ) : selectedGoal ? (
                <SharedGoalPanel
                  {...market}
                  goal={selectedGoal}
                  competitors={goalCompetitors}
                  pickedId={selectedProjectId}
                  onPick={handlePick}
                  onDetails={() => setDetails(true)}
                  onClose={clearSelection}
                  prizePoolLabel={prizePoolLabel}
                  oddsLoading={liveOdds.loading}
                  jbProjectId={liveOdds.jbProjectId}
                  refreshNonce={refreshNonce}
                />
              ) : selectedTree ? (
                <TechTreePanel
                  tree={selectedTree}
                  organizations={dataset.organizations}
                  onClose={clearSelection}
                  onSelectProject={handleSelectProject}
                />
              ) : null}
            </div>
          </section>

          {live && (
            <TimelineScrubber
              minYear={yearRange.min}
              maxYear={yearRange.max}
              year={year}
              onChange={(y) => {
                setYear(y)
                setPlaying(false)
                replaceMoonbaseQuery({ race: selectedGoalId, year: y })
              }}
              playing={playing}
              onTogglePlay={() => setPlaying((p) => !p)}
              arrivals={arrivals}
              nowYear={atlasNowYear()}
            />
          )}
        </div>

        {/* The one control that stays, since it is the way back besides Escape. */}
        {live && (
          <button
            type="button"
            className={b.hide}
            onClick={() => setCinematic((on) => !on)}
            data-hidden={cinematic}
          >
            {cinematic ? <EyeIcon aria-hidden /> : <EyeSlashIcon aria-hidden />}
            <span>{cinematic ? 'Show panels' : 'Hide panels'}</span>
          </button>
        )}
      </div>
    </>
  )
}

/** Who leads each race on the start card. Read here so it is on the page from the first look. */
export async function getStaticProps() {
  const standings = await readLadderStandings()
  return { props: { standings }, revalidate: 300 }
}
