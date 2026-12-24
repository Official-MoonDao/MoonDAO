import { ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { trackMyMoonbase } from '@/lib/analytics/ga4'
import { SEED_ATLAS } from '@/lib/lunar-atlas'
import { decorById } from '@/lib/my-moonbase/decor'
import {
  CELL_M,
  footprintCenterM,
  itemAt,
  sanitizeLayout,
  type Cell,
  type ItemKind,
  type PlacedItem,
} from '@/lib/my-moonbase/grid'
import { JOBS, analyzeBase, assetRoles } from '@/lib/my-moonbase/operations'
import { isPredictableRace } from '@/lib/my-moonbase/picks'
import { formatScore } from '@/lib/my-moonbase/score'
import type { VisitorPick } from '@/lib/my-moonbase/serverPicks'
import { baseCounts } from '@/lib/my-moonbase/share'
import { readStoredShareId } from '@/lib/my-moonbase/useMoonbaseSync'
import { HUD_LINK, HUD_PANEL, HUD_PRIMARY, HUD_SECONDARY } from '@/components/lunar-atlas/hud'
import BuilderScene, { SceneFallback } from './LazyBuilderScene'
import OperationsPanel, { operationsTone, type JobRow } from './OperationsPanel'
import { buildAssetCatalog, type AssetInfo, type CameraFocus } from './assets'

const NO_ITEMS: ReadonlySet<string> = new Set()

type Selected = { name: string; detail: string; dropped?: boolean }

export type VisitedBase = {
  id: string
  /** Already made safe to show: see `publicBaseName`. */
  name: string
  /** As saved. Checked again here against this browser's catalogue. */
  layout: unknown
}

/**
 * Someone else's base, to look around but not to change: the plot as they
 * left it, and the predictions it is built from.
 */
export default function MoonbaseVisit({
  base,
  picks,
  picksComplete,
  score = null,
}: {
  base: VisitedBase
  /** What the builder backs. Null when it could not be read. */
  picks: VisitorPick[] | null
  /** False when `picks` may be missing some, so nothing is shown as given up. */
  picksComplete: boolean
  /** The Base Score last worked out for it, if any. */
  score?: number | null
}) {
  const dataset = SEED_ATLAS
  const catalog = useMemo(() => buildAssetCatalog(dataset), [dataset])
  const assetInfo = useCallback((projectId: string) => catalog.get(projectId), [catalog])
  const spanFor = useCallback(
    (kind: ItemKind, ref: string) =>
      kind === 'asset' ? catalog.get(ref)?.span : decorById(ref)?.span,
    [catalog]
  )
  const layout = useMemo(() => sanitizeLayout(base.layout, spanFor), [base.layout, spanFor])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focus, setFocus] = useState<CameraFocus | null>(null)
  const [listOpen, setListOpen] = useState(true)
  const [opsOpen, setOpsOpen] = useState(false)
  const [touch, setTouch] = useState(false)
  const [skipScene, setSkipScene] = useState(false)
  const [mine, setMine] = useState(false)

  useEffect(() => {
    try {
      setSkipScene(new URLSearchParams(window.location.search).has('noglobe'))
    } catch {
      /* ignore */
    }
    if (window.innerWidth < 640) setListOpen(false)
    setTouch(window.matchMedia('(pointer: coarse)').matches)
    const own = readStoredShareId() === base.id
    setMine(own)
    trackMyMoonbase('my_moonbase_visit', { own })
  }, [base.id])

  // A fixed, fullscreen scene, as in the builder.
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

  const placed = useMemo(() => {
    const byRef = new Map<string, PlacedItem>()
    for (const item of layout.items) if (item.kind === 'asset') byRef.set(item.ref, item)
    return byRef
  }, [layout.items])

  // Hardware the builder has stopped backing stays as an empty lot, the way
  // they see it themselves. Only when every prediction was read: a partial
  // read must not empty lots that are still backed.
  const heldBackIds = useMemo(() => {
    if (!picks || !picksComplete) return NO_ITEMS
    const backed = new Set(picks.map((pick) => pick.projectId))
    const ids = new Set<string>()
    for (const item of layout.items) {
      if (item.kind === 'asset' && !backed.has(item.ref)) ids.add(item.id)
    }
    return ids
  }, [picks, picksComplete, layout.items])

  const roles = useMemo(() => assetRoles(dataset.sharedGoals), [dataset.sharedGoals])
  const report = useMemo(
    () =>
      analyzeBase(layout, {
        rolesOf: (ref) => roles.get(ref),
        nameOf: (item) =>
          item.kind === 'asset'
            ? catalog.get(item.ref)?.project.name ?? 'This hardware'
            : decorById(item.ref)?.label ?? 'Scenery',
        inactiveIds: heldBackIds,
      }),
    [layout, roles, catalog, heldBackIds]
  )
  const jobRows = useMemo<JobRow[]>(
    () =>
      JOBS.map((def) => {
        const itemId = report.jobs.find((status) => status.job === def.id)?.itemId
        const item = itemId ? layout.items.find((it) => it.id === itemId) : undefined
        return { job: def.id, itemName: item && catalog.get(item.ref)?.project.name }
      }),
    [report.jobs, layout.items, catalog]
  )

  const races = useMemo(
    () =>
      dataset.sharedGoals.filter(isPredictableRace).map((goal) => ({
        goal,
        assets: (picks ?? [])
          .filter((pick) => pick.goalIds.includes(goal.id))
          .map((pick) => catalog.get(pick.projectId))
          .filter((asset): asset is AssetInfo => Boolean(asset)),
      })),
    [dataset.sharedGoals, picks, catalog]
  )
  const predicted = races.filter((race) => race.assets.length > 0)
  const open = races.filter((race) => race.assets.length === 0)

  const flyTo = (item: PlacedItem) => {
    const centre = footprintCenterM(item.x, item.z, item.span)
    setSelectedId(item.id)
    setFocus((prev) => ({
      xM: centre.x,
      zM: centre.z,
      distM: Math.min(170, Math.max(40, item.span * CELL_M * 2 + 30)),
      nonce: (prev?.nonce ?? 0) + 1,
    }))
    if (window.innerWidth < 640) setListOpen(false)
  }

  const selectedItem = selectedId ? layout.items.find((item) => item.id === selectedId) : undefined
  const selected = useMemo<Selected | null>(() => {
    if (!selectedItem) return null
    if (selectedItem.kind === 'decor') {
      return { name: decorById(selectedItem.ref)?.label ?? 'Scenery', detail: 'Scenery' }
    }
    const info = catalog.get(selectedItem.ref)
    if (heldBackIds.has(selectedItem.id)) {
      return {
        name: info?.project.name ?? selectedItem.ref,
        detail: 'An empty lot. The builder no longer predicts this one.',
        dropped: true,
      }
    }
    const inRaces = races
      .filter((race) => race.assets.some((asset) => asset.project.id === selectedItem.ref))
      .map((race) => race.goal.title)
    return {
      name: info?.project.name ?? selectedItem.ref,
      detail: [info?.orgName, inRaces.length ? `Predicted to win: ${inRaces.join(', ')}` : '']
        .filter(Boolean)
        .join('. '),
    }
  }, [selectedItem, catalog, heldBackIds, races])

  const counts = baseCounts(layout)
  const hint = touch
    ? 'Drag to move, two fingers to turn and zoom, tap hardware to name it'
    : 'Drag to move, right-drag to turn, scroll to zoom, click hardware to name it'

  return (
    <div className="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-black">
      <div
        className="absolute inset-0"
        role="region"
        aria-label={`${base.name}, a 3D moonbase built from predictions`}
      >
        {skipScene ? (
          <SceneFallback />
        ) : (
          <BuilderScene
            layout={layout}
            tool="select"
            pending={null}
            roadStart={null}
            selectedId={selectedId}
            heldBackIds={heldBackIds}
            assetInfo={assetInfo}
            focus={focus}
            operations={opsOpen ? report : null}
            onCellClick={(cell: Cell) => setSelectedId(itemAt(layout, cell)?.id ?? null)}
            onItemClick={setSelectedId}
            onBackgroundClick={() => setSelectedId(null)}
          />
        )}
      </div>

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-5">
          <div className="flex min-h-0 w-full flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl [scrollbar-width:none] sm:w-80">
            <div className={`${HUD_PANEL} shrink-0 p-5`}>
              <Link
                href="/moonbase"
                className="-ml-1 inline-flex items-center gap-1 rounded-md text-[13px] text-white/60 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeftIcon className="h-3.5 w-3.5" />
                Moon Base Zero
              </Link>
              <h1 className="mt-3 truncate text-xl font-semibold tracking-[-0.01em] text-white">
                {base.name}
              </h1>
              {score !== null && score > 0 && (
                <p className="mt-1 text-sm tabular-nums text-white">
                  Base Score {formatScore(score)}
                  <Link href="/moonbase/leaderboard" className={`ml-3 text-white/60 ${HUD_LINK}`}>
                    Leaderboard
                  </Link>
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-white/50">
                  {counts.assets} {counts.assets === 1 ? 'machine' : 'machines'}, {counts.scenery} scenery,{' '}
                  {counts.roads} road
                </p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpsOpen((value) => !value)
                    setListOpen(false)
                  }}
                  aria-expanded={opsOpen}
                  className={`${HUD_SECONDARY} h-9 justify-between px-2.5 text-[13px] ${
                    opsOpen ? 'bg-white/[0.18]' : ''
                  }`}
                >
                  <span>
                    Running{' '}
                    <span className={`tabular-nums ${operationsTone(report.percent)}`}>
                      {report.percent}%
                    </span>
                  </span>
                  {opsOpen ? (
                    <ChevronUpIcon className="h-3 w-3" />
                  ) : (
                    <ChevronDownIcon className="h-3 w-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setListOpen((value) => !value)
                    setOpsOpen(false)
                  }}
                  aria-expanded={listOpen}
                  className={`${HUD_SECONDARY} h-9 justify-between px-2.5 text-[13px] ${
                    listOpen ? 'bg-white/[0.18]' : ''
                  }`}
                >
                  Predictions
                  {listOpen ? (
                    <ChevronUpIcon className="h-3 w-3" />
                  ) : (
                    <ChevronDownIcon className="h-3 w-3" />
                  )}
                </button>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/60">
                {mine
                  ? 'This is your base, as visitors see it.'
                  : 'Someone built this from the hardware they predict will win each race to the Moon.'}
              </p>
              <Link
                href="/moonbase/mine"
                onClick={() => trackMyMoonbase('my_moonbase_visit_cta', { own: mine })}
                className={`${HUD_PRIMARY} mt-3 h-10 w-full px-3 text-sm`}
              >
                {mine ? 'Edit your base' : score ? 'Build yours and beat it' : 'Build your own'}
              </Link>
            </div>

            {opsOpen && (
              <div className="flex max-h-[38vh] min-h-0 flex-col sm:max-h-none sm:min-h-[16rem]">
                <OperationsPanel
                  report={report}
                  rows={jobRows}
                  overlay
                  readOnly
                  onToggleOverlay={() => setOpsOpen(false)}
                  onFind={(itemId) => {
                    const item = layout.items.find((it) => it.id === itemId)
                    if (item) flyTo(item)
                  }}
                />
              </div>
            )}

            {listOpen && (
              <div className={`${HUD_PANEL} flex max-h-[38vh] min-h-0 flex-col overflow-hidden sm:max-h-none sm:min-h-[16rem]`}>
                <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
                  <h2 className="text-base font-semibold text-white">
                    {mine ? 'Your predictions' : 'Their predictions'}
                  </h2>
                  {picks && (
                    <span className="text-[13px] text-white/45">
                      {predicted.length} of {races.length} races
                    </span>
                  )}
                </div>
                {!picks && (
                  <p className="px-5 pb-4 pt-2 text-sm text-amber-200">
                    Their predictions could not be read just now. The base is shown as it was saved.
                    Reload to try again.
                  </p>
                )}
                {picks && !picksComplete && (
                  <p className="px-5 pt-2 text-[13px] text-amber-200">
                    Some predictions could not be read, so this list may be missing hardware.
                  </p>
                )}
                {picks && predicted.length === 0 && (
                  <p className="px-5 pb-4 pt-2 text-sm text-white/60">
                    No predictions yet. This base is scenery and roads so far.
                  </p>
                )}
                {picks && (
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4 pt-3">
                    {predicted.map(({ goal, assets }) => (
                      <section key={goal.id}>
                        <h3 className="truncate px-2 text-[13px] font-medium text-white/50">
                          {goal.title}
                        </h3>
                        <ul className="mt-1 space-y-1">
                          {assets.map((asset) => {
                            const item = placed.get(asset.project.id)
                            return (
                              <li
                                key={asset.project.id}
                                className="flex items-center gap-2 rounded-lg px-2 py-1.5"
                              >
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: asset.accent }}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium text-white">
                                    {asset.project.name}
                                  </span>
                                  <span className="block truncate text-[13px] text-white/45">
                                    {asset.orgName}
                                  </span>
                                </span>
                                {item ? (
                                  <button
                                    type="button"
                                    onClick={() => flyTo(item)}
                                    className={`${HUD_SECONDARY} shrink-0 gap-1.5 px-2.5 py-1 text-[13px]`}
                                  >
                                    Find
                                  </button>
                                ) : (
                                  <span className="shrink-0 text-[13px] text-white/45">
                                    Not placed
                                  </span>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    ))}
                    {open.length > 0 && predicted.length > 0 && (
                      <section>
                        <h3 className="px-2 text-[13px] font-medium text-white/50">
                          Not predicted yet
                        </h3>
                        <ul className="mt-1">
                          {open.map(({ goal }) => (
                            <li key={goal.id} className="truncate px-2 py-1 text-sm text-white/50">
                              {goal.title}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {heldBackIds.size > 0 && (
                      <p className="px-2 text-[13px] leading-relaxed text-white/45">
                        Amber lots mark hardware the builder placed and has since stopped
                        predicting.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-center px-3 pb-4 sm:pb-5">
          {selected ? (
            <div className={`${HUD_PANEL} max-w-full px-4 py-3`}>
              <p className="truncate text-sm font-semibold text-white">{selected.name}</p>
              {selected.detail && (
                <p
                  className={`text-[13px] ${selected.dropped ? 'text-amber-200' : 'text-white/50'}`}
                >
                  {selected.detail}
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-lg bg-[#101113]/80 px-3 py-1.5 text-center text-[13px] text-white/70">
              {hint}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
