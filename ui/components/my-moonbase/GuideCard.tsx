import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline'
import { STAGES, type GuideStep } from '@/lib/my-moonbase/guide'

const ACTION: Record<Exclude<GuideStep['kind'], 'done'>, string> = {
  predict: 'Predict',
  place: 'Place it',
  fix: 'Show me',
  power: 'Place a solar array',
}

function body(step: GuideStep, hardwareName: string | undefined): string {
  switch (step.kind) {
    case 'predict':
      return step.stage.why
    case 'place':
      return `${hardwareName ?? 'Your pick'} is ready to place. ${step.stage.where}`
    case 'fix':
      return step.text
    case 'power':
      return 'Your hardware is waiting on power and nothing here makes any. Set a solar array against the same road. Night power and a reactor come in later steps.'
    case 'done':
      return ''
  }
}

/**
 * The one thing to do next, always on screen. While something is being
 * carried it gives way to advice on where that thing goes.
 */
export default function GuideCard({
  step,
  hardwareName,
  carrying,
  ending,
  open,
  onToggle,
  onAction,
}: {
  step: GuideStep
  /** The hardware the step is about, for the place step. */
  hardwareName?: string
  /** What is riding the pointer, and where it belongs. Takes over the card while set. */
  carrying: { name: string; tip: string } | null
  /** How the guide closes once every step is done: where the base ranks and what to do about it. */
  ending: { text: string; label: string; action: 'join' | 'share' | null }
  open: boolean
  onToggle: () => void
  onAction: () => void
}) {
  const done = step.kind === 'done' ? STAGES.length : step.number - 1
  const heading = carrying
    ? `Placing ${carrying.name}`
    : step.kind === 'done'
    ? 'Base complete'
    : step.stage.title
  const eyebrow =
    carrying || step.kind === 'done' ? 'Guide' : `Step ${step.number} of ${STAGES.length}`

  return (
    <div className="pointer-events-auto shrink-0 rounded-2xl border border-cyan-300/30 bg-black/60 px-4 py-2.5 backdrop-blur-md">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-cyan-300/80">
            {eyebrow}
          </span>
          <span className="block truncate text-sm font-semibold text-white">{heading}</span>
        </span>
        {open ? (
          <ChevronUpIcon className="h-3.5 w-3.5 shrink-0 text-white/50" />
        ) : (
          <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-white/50" />
        )}
      </button>
      {open && (
        <>
          <p className="mt-1 text-[11px] leading-relaxed text-white/75">
            {carrying ? carrying.tip : step.kind === 'done' ? ending.text : body(step, hardwareName)}
          </p>
          {!carrying && (step.kind !== 'done' || ending.action) && (
            <button
              type="button"
              onClick={onAction}
              className="mt-2 w-full rounded-lg bg-cyan-300 px-3 py-1.5 text-xs font-bold text-black transition hover:bg-cyan-200"
            >
              {step.kind === 'done' ? ending.label : ACTION[step.kind]}
            </button>
          )}
          <div
            className="mt-2 flex gap-0.5"
            role="img"
            aria-label={`${done} of ${STAGES.length} steps done`}
          >
            {STAGES.map((stage, index) => (
              <span
                key={stage.goalId}
                className={`h-1 flex-1 rounded-full ${index < done ? 'bg-cyan-300' : 'bg-white/15'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
