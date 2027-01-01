import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react'

const EASE = [0.32, 0.72, 0, 1] as const

type StepTransitionProps = {
  /** Changing this swaps the step. */
  stepKey: string
  children: ReactNode
}

const CurrentStep = createContext<StepTransitionProps>({ stepKey: '', children: null })

/**
 * Takes its content from the context, not from props. When a step has faded out, `AnimatePresence`
 * draws the next one again as it was a moment before, which wiped out a letter or digit typed in
 * that frame.
 */
function Step({ stepKey }: { stepKey: string }) {
  const current = useContext(CurrentStep)
  const content = useRef<ReactNode>(null)
  if (current.stepKey === stepKey) content.current = current.children
  return <>{content.current}</>
}

/**
 * Cross-fades between steps while the card glides to the new height, so nothing
 * jumps. Short on purpose: the next step should feel like it was already there.
 */
export default function StepTransition({ stepKey, children }: StepTransitionProps) {
  const reduceMotion = useReducedMotion()
  const innerRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [settled, setSettled] = useState(true)
  const previousKey = useRef(stepKey)

  useEffect(() => {
    const node = innerRef.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (previousKey.current === stepKey) return
    previousKey.current = stepKey
    setSettled(false)
    const timer = setTimeout(() => setSettled(true), 340)
    return () => clearTimeout(timer)
  }, [stepKey])

  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE }}
      // Clipping is only needed mid-swap. Left on, it would cut off focus rings.
      style={{ overflow: settled ? 'visible' : 'hidden' }}
    >
      <div ref={innerRef} className="relative">
        <CurrentStep.Provider value={{ stepKey, children }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={stepKey}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.22, ease: EASE }}
            >
              <Step stepKey={stepKey} />
            </motion.div>
          </AnimatePresence>
        </CurrentStep.Provider>
      </div>
    </motion.div>
  )
}
