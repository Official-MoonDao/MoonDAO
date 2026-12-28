import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'
import { JOBS, type Job, type OperationsReport } from '@/lib/my-moonbase/operations'
import { HUD_PANEL, HUD_PRIMARY, HUD_SECONDARY } from '@/components/lunar-atlas/hud'

/** What the visitor can do about a job nothing on the plot is doing. */
export type JobAction =
  | { type: 'place'; projectId: string; name: string }
  | { type: 'predict' }

export type JobRow = {
  job: Job
  /** The hardware doing the job, when something is. */
  itemName?: string
  action?: JobAction
}

const STATE_COLOR = {
  running: 'bg-emerald-400',
  limited: 'bg-amber-300',
  off: 'bg-red-400',
  missing: 'bg-white/20',
} as const

export function operationsTone(percent: number): string {
  return percent >= 80 ? 'text-emerald-300' : percent >= 40 ? 'text-amber-200' : 'text-white/80'
}

/**
 * How well the base would run: the nine jobs, what is holding each back, and
 * a switch for drawing it all on the plot.
 */
export default function OperationsPanel({
  report,
  rows,
  overlay,
  readOnly = false,
  onToggleOverlay,
  onFind,
  onPlace,
  onPredict,
}: {
  report: OperationsReport
  rows: readonly JobRow[]
  overlay: boolean
  /** A visitor's view: nothing to place, predict or fix. */
  readOnly?: boolean
  onToggleOverlay: () => void
  onFind: (itemId: string) => void
  onPlace?: (projectId: string) => void
  onPredict?: () => void
}) {
  const byJob = new Map(rows.map((row) => [row.job, row]))
  const running = report.jobs.filter((status) => status.level > 0).length

  return (
    <div className={`${HUD_PANEL} flex min-h-0 overflow-hidden flex-col`}>
      <div className="px-5 pt-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-white/60">Running</h2>
            <p className={`mt-1 text-3xl font-semibold leading-none tabular-nums ${operationsTone(report.percent)}`}>
              {report.percent}%
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleOverlay}
            aria-pressed={overlay}
            className={`${overlay ? HUD_PRIMARY : HUD_SECONDARY} gap-1.5 px-2.5 py-1.5 text-[13px]`}
          >
            {overlay ? <EyeIcon className="h-3.5 w-3.5" /> : <EyeSlashIcon className="h-3.5 w-3.5" />}
            Show on plot
          </button>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left bg-white transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${report.percent / 100})` }}
          />
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-white/60">
          {running} of {JOBS.length} jobs running. Each race gives its hardware a job, and where you
          put it decides how well the job runs.
        </p>
        {overlay && (
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/55">
            <li className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Powered road
            </li>
            <li className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-300" /> Solar only
            </li>
            <li className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-red-400" /> Blast zone
            </li>
            <li className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-orange-400" /> Reactor keep-out
            </li>
            <li className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-cyan-300" /> Comms range
            </li>
          </ul>
        )}
      </div>

      <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {!readOnly && report.issues.length > 0 && (
          <section>
            <h3 className="px-2 text-[13px] font-medium text-white/50">
              To fix
            </h3>
            <ul className="mt-1 space-y-1">
              {report.issues.map((issue) => (
                <li
                  key={`${issue.itemId ?? 'plot'}:${issue.kind}`}
                  className="flex items-start gap-2 rounded-lg px-2 py-1.5"
                >
                  <span className="min-w-0 flex-1 text-[13px] leading-relaxed text-white/80">
                    {issue.text}
                    {issue.loss > 0 && (
                      <span className="ml-1 whitespace-nowrap font-semibold text-emerald-300">
                        +{issue.loss}%
                      </span>
                    )}
                  </span>
                  {issue.itemId && (
                    <button
                      type="button"
                      onClick={() => onFind(issue.itemId as string)}
                      className={`${HUD_SECONDARY} shrink-0 gap-1.5 px-2.5 py-1 text-[13px]`}
                    >
                      Find
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="px-2 text-[13px] font-medium text-white/50">
            Jobs
          </h3>
          <ul className="mt-1 space-y-0.5">
            {JOBS.map((def) => {
              const status = report.jobs.find((entry) => entry.job === def.id)
              const row = byJob.get(def.id)
              const itemId = status?.itemId
              const state = !itemId
                ? 'missing'
                : status.level === 0
                ? 'off'
                : status.level < 1
                ? 'limited'
                : 'running'
              return (
                <li key={def.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${STATE_COLOR[state]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-white">{def.label}</span>
                      <span className="shrink-0 text-[13px] tabular-nums text-white/50">
                        {itemId ? `${Math.round((status?.level ?? 0) * 100)}%` : ''}
                      </span>
                    </span>
                    <span className="block text-[13px] leading-snug text-white/45">
                      {itemId ? row?.itemName ?? def.does : def.missing}
                    </span>
                  </span>
                  {itemId ? (
                    <button
                      type="button"
                      onClick={() => onFind(itemId)}
                      className={`${HUD_SECONDARY} shrink-0 gap-1.5 px-2.5 py-1 text-[13px]`}
                    >
                      Find
                    </button>
                  ) : readOnly ? null : row?.action?.type === 'place' ? (
                    <button
                      type="button"
                      onClick={() =>
                        row.action?.type === 'place' && onPlace?.(row.action.projectId)
                      }
                      title={`Place ${row.action.name}`}
                      className={`${HUD_PRIMARY} shrink-0 px-3 py-1 text-[13px]`}
                    >
                      Place
                    </button>
                  ) : row?.action?.type === 'predict' ? (
                    <button
                      type="button"
                      onClick={onPredict}
                      className={`${HUD_PRIMARY} shrink-0 px-2 py-1 text-[13px]`}
                    >
                      Predict
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
