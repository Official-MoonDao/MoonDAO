import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ReactNode, useEffect, useRef, useState } from 'react'

const EASE = [0.32, 0.72, 0, 1] as const

type StepTransitionProps = {
  /** Changing this swaps the step. */
  stepKey: string
  children: ReactNode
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
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={stepKey}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.22, ease: EASE }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}
