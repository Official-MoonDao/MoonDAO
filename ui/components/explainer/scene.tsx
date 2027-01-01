import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from 'framer-motion'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'

export const SPRING = { type: 'spring', stiffness: 120, damping: 20 } as const

/** `tour` sits over the Moon Base Zero scene, so it is shorter and opaque enough to read. */
export type SceneVariant = 'page' | 'tour'

export type SceneProps = {
  variant?: SceneVariant
  /**
   * Plays from the start each time this turns true and resets when it turns
   * false. The tour sets it from the active stop, since every tour card shares
   * one fixed frame and would otherwise count as on screen from page load.
   * Without it the scene plays once when it comes into view.
   */
  active?: boolean
}

export type SceneTag = { label: string; text: string; bg: string }

// On a page the frame grows with its text, so nothing is ever cut off. The tour
// stacks its cards in one spot, so there the height is fixed.
const FRAME: Record<SceneVariant, Record<'box' | 'tag' | 'note' | 'caption', string>> = {
  page: {
    box: 'min-h-[27rem] sm:min-h-[25rem] rounded-[1.1rem] bg-white/[0.07] p-5 sm:p-7',
    tag: 'text-base',
    note: 'text-base text-white/75',
    caption: 'min-h-[4.5em] text-base leading-normal text-white/85 sm:min-h-[3em]',
  },
  tour: {
    box: 'h-[332px] rounded-2xl bg-[#070a12]/90 p-4 backdrop-blur-md sm:p-5',
    tag: 'text-[13px]',
    note: 'text-[13px] text-white/70',
    caption: 'min-h-[2.6em] text-sm leading-snug text-white/85',
  },
}

/**
 * Which step of `steps` the scene is on, on a timeline that starts when the
 * scene is active (or seen). One-shot by default; with `loop` it holds the last
 * step briefly, starts over, and pauses while off screen. Reduced motion jumps
 * to the last step.
 */
export function useSceneStep(
  ref: RefObject<Element>,
  steps: number,
  active: boolean | undefined,
  replayKey: number,
  loop = false
): { step: number; done: boolean } {
  // The server can't know the visitor's setting, so the first render matches its page.
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const reduce = useReducedMotion() && ready
  const inView = useInView(ref, { amount: 0.4, once: !loop })
  const playing = active ?? inView
  const timeline = useMotionValue(0)
  const toStep = (v: number) => Math.max(0, Math.min(steps - 1, Math.floor(v * steps)))
  const [step, setStep] = useState(0)
  useMotionValueEvent(timeline, 'change', (v) => setStep(toStep(v)))

  useEffect(() => {
    if (reduce) return
    timeline.set(0)
    if (!playing) return
    const controls = animate(timeline, 1, {
      duration: steps * 1.15,
      ease: 'linear',
      ...(loop ? { repeat: Infinity, repeatDelay: 2.5 } : {}),
    })
    return () => controls.stop()
  }, [reduce, playing, timeline, steps, replayKey, loop])

  const shown = reduce ? steps - 1 : step
  return { step: shown, done: shown === steps - 1 }
}

export function useReplay() {
  const [key, setKey] = useState(0)
  return { key, replay: () => setKey((k) => k + 1) }
}

export function SceneFrame({
  sceneRef,
  label,
  variant = 'page',
  tag,
  title,
  caption,
  onReplay,
  children,
}: {
  sceneRef: RefObject<HTMLDivElement>
  label: string
  variant?: SceneVariant
  tag: SceneTag
  title: string
  caption: ReactNode
  onReplay?: () => void
  children: ReactNode
}) {
  const look = FRAME[variant]
  return (
    <div ref={sceneRef} className={`relative flex w-full flex-col overflow-hidden ${look.box}`}>
      {/* The drawing is one picture to a screen reader. The replay button is not part of it. */}
      <div role="img" aria-label={label} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 font-semibold ${look.tag} ${tag.bg} ${tag.text}`}
          >
            {tag.label}
          </span>
          <span className={`truncate ${look.note}`}>
            {variant === 'page' ? 'Example' : `${title}, an example`}
          </span>
        </div>
        <div
          className={
            variant === 'page'
              ? 'relative mt-5 flex min-h-0 flex-1 flex-col justify-center [&>*]:w-full'
              : 'relative mt-3 min-h-0 flex-1'
          }
        >
          {children}
        </div>
      </div>
      <div
        className={`flex items-end justify-between gap-3 ${variant === 'page' ? 'mt-5' : 'mt-2'}`}
      >
        <div className={look.caption}>{caption}</div>
        {onReplay &&
          (variant === 'page' ? (
            <button
              type="button"
              onClick={onReplay}
              aria-label="Play again"
              className="-mb-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffce5c]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M4 4v6h6M4.6 15a8 8 0 1 0 .9-7.6L4 10"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplay}
              className="min-h-[36px] shrink-0 rounded-lg bg-white/10 px-3 text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffce5c]"
            >
              Replay
            </button>
          ))}
      </div>
    </div>
  )
}

/** Caption that cross-fades per step, so each step says one thing. */
export function StepCaption({ step, lines }: { step: number; lines: ReactNode[] }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.p
        key={step}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2 }}
      >
        {lines[Math.min(step, lines.length - 1)]}
      </motion.p>
    </AnimatePresence>
  )
}
