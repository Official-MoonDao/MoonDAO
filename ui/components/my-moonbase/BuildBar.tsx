import {
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ArrowsPointingOutIcon,
  CursorArrowRaysIcon,
  CubeIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'
import { useState, type ReactNode } from 'react'
import { DECOR, DECOR_GROUPS } from '@/lib/my-moonbase/decor'
import { HUD_PANEL, HUD_PRIMARY, HUD_QUIET, HUD_SECONDARY } from '@/components/lunar-atlas/hud'
import type { BuilderTool } from './assets'

function RoadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 3 4 21M16 3l4 18M12 4v3m0 4v3m0 4v2" />
    </svg>
  )
}

function ToolButton({
  label,
  title,
  active = false,
  disabled = false,
  danger = false,
  onClick,
  children,
}: {
  label: string
  title?: string
  active?: boolean
  disabled?: boolean
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-pressed={active}
      className={`flex min-w-[3.5rem] shrink-0 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100 motion-reduce:transition-none ${
        active
          ? danger
            ? 'bg-red-400 text-black'
            : 'bg-white text-[#101113]'
          : 'text-white/70 hover:bg-white/[0.08] hover:text-white'
      }`}
    >
      {children}
      {label}
    </button>
  )
}

export type SelectedSummary = {
  name: string
  detail?: string
  /** The visitor no longer backs this asset, so only its empty plot is drawn. */
  locked: boolean
  /** Its job and what is holding it back, or what it is for. */
  status?: { lines: string[]; tone: 'good' | 'warn' | 'info' }
  /** Opens the predict window for it. Unset when no race it runs in is open. */
  onPredictAgain?: () => void
}

export default function BuildBar({
  tool,
  pendingDecorId,
  hint,
  selected,
  canUndo,
  canRedo,
  isEmpty,
  onTool,
  onPickDecor,
  onUndo,
  onRedo,
  onClear,
  onRotate,
  onMove,
  onRemove,
}: {
  tool: BuilderTool
  /** Scenery riding the pointer, if any. */
  pendingDecorId: string | null
  hint: string
  selected: SelectedSummary | null
  canUndo: boolean
  canRedo: boolean
  isEmpty: boolean
  onTool: (tool: 'select' | 'road' | 'erase') => void
  onPickDecor: (id: string) => void
  onUndo: () => void
  onRedo: () => void
  onClear: () => void
  onRotate: () => void
  onMove: () => void
  onRemove: () => void
}) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const pickTool = (next: 'select' | 'road' | 'erase') => {
    setPaletteOpen(false)
    setConfirmClear(false)
    onTool(next)
  }

  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-2">
      {selected && (
        <div className={`${HUD_PANEL} flex max-w-full flex-wrap xl:max-w-[36rem] items-center gap-x-4 gap-y-2 px-4 py-3`}>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{selected.name}</p>
            {selected.locked ? (
              <p className="text-[13px] text-amber-200">
                You no longer predict this one.{' '}
                {selected.onPredictAgain && (
                  <button
                    type="button"
                    onClick={selected.onPredictAgain}
                    className="font-semibold underline"
                  >
                    Predict it again
                  </button>
                )}
              </p>
            ) : (
              selected.detail && (
                <p className="truncate text-[13px] text-white/50">{selected.detail}</p>
              )
            )}
            {!selected.locked &&
              selected.status?.lines.map((line) => (
                <p
                  key={line}
                  className={`mt-0.5 max-w-[26rem] text-[13px] leading-snug ${
                    selected.status?.tone === 'good'
                      ? 'text-emerald-300'
                      : selected.status?.tone === 'warn'
                      ? 'text-amber-200'
                      : 'text-white/60'
                  }`}
                >
                  {line}
                </p>
              ))}
          </div>
          <div className="flex items-center gap-1">
            {!selected.locked && (
              <>
                <button
                  type="button"
                  onClick={onRotate}
                  title="Rotate (R)"
                  className={`${HUD_SECONDARY} gap-1.5 px-2.5 py-1 text-[13px]`}
                >
                  <ArrowPathIcon className="h-3.5 w-3.5" />
                  Rotate
                </button>
                <button
                  type="button"
                  onClick={onMove}
                  title="Move (M)"
                  className={`${HUD_SECONDARY} gap-1.5 px-2.5 py-1 text-[13px]`}
                >
                  <ArrowsPointingOutIcon className="h-3.5 w-3.5" />
                  Move
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onRemove}
              title="Remove (Delete)"
              className={`${HUD_QUIET} gap-1.5 px-2.5 py-1 text-[13px] text-red-300 hover:text-red-200`}
            >
              <TrashIcon className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>
      )}

      {paletteOpen && (
        <div className={`${HUD_PANEL} w-[min(92vw,30rem)] p-4`}>
          {DECOR_GROUPS.map((group) => (
            <div key={group} className="mb-4 last:mb-0">
              <p className="mb-2 text-[13px] font-medium text-white/50">
                {group}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DECOR.filter((decor) => decor.group === group).map((decor) => (
                  <button
                    key={decor.id}
                    type="button"
                    onClick={() => {
                      // Out of the way: the palette sits over the ground it is about to go on.
                      setPaletteOpen(false)
                      onPickDecor(decor.id)
                    }}
                    aria-pressed={pendingDecorId === decor.id}
                    className={`${
                      pendingDecorId === decor.id ? HUD_PRIMARY : HUD_SECONDARY
                    } px-3 py-1.5 text-[13px]`}
                  >
                    {decor.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="rounded-lg bg-[#101113]/80 px-3 py-1.5 text-center text-[13px] text-white/70">
        {hint}
      </p>

      <div className={`${HUD_PANEL} flex max-w-full items-center gap-1 overflow-x-auto p-1.5`}>
        <ToolButton
          label="Select"
          title="Select and move the camera (Esc)"
          active={tool === 'select' && !paletteOpen}
          onClick={() => pickTool('select')}
        >
          <CursorArrowRaysIcon className="h-5 w-5" />
        </ToolButton>
        <ToolButton
          label="Road"
          title="Build road: click a start, then an end"
          active={tool === 'road'}
          onClick={() => pickTool('road')}
        >
          <RoadIcon className="h-5 w-5" />
        </ToolButton>
        <ToolButton
          label="Scenery"
          title="Lights, solar, cargo and rocks"
          active={paletteOpen || pendingDecorId !== null}
          onClick={() => {
            setConfirmClear(false)
            setPaletteOpen((open) => !open)
          }}
        >
          <CubeIcon className="h-5 w-5" />
        </ToolButton>
        <ToolButton
          label="Erase"
          title="Erase: click a road tile or an item"
          active={tool === 'erase'}
          danger
          onClick={() => pickTool('erase')}
        >
          <TrashIcon className="h-5 w-5" />
        </ToolButton>

        <span className="w-3 shrink-0" />

        <ToolButton label="Undo" disabled={!canUndo} onClick={onUndo}>
          <ArrowUturnLeftIcon className="h-5 w-5" />
        </ToolButton>
        <ToolButton label="Redo" disabled={!canRedo} onClick={onRedo}>
          <ArrowUturnRightIcon className="h-5 w-5" />
        </ToolButton>

        <span className="w-3 shrink-0" />

        {confirmClear ? (
          <div className="flex items-center gap-1 px-1">
            <button
              type="button"
              onClick={() => {
                setConfirmClear(false)
                onClear()
              }}
              className={`${HUD_PRIMARY} shrink-0 bg-red-400 px-3 py-2 text-[13px] hover:bg-red-300`}
            >
              Clear plot
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className={`${HUD_QUIET} px-3 py-2 text-[13px]`}
            >
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isEmpty}
            onClick={() => setConfirmClear(true)}
            className={`${HUD_QUIET} px-3 py-2 text-[13px]`}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  )
}
