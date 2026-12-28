import { useEffect, useRef } from 'react'

const DURATION_MS = 1400
const STEP_MS = 48

type CountUpProps = {
  value: number
  prefix?: string
  suffix?: string
}

/**
 * Counts up to a figure the first time it is seen. The final figure is what
 * renders, so it is right without JS, under reduced motion and for screen readers.
 */
export default function CountUp({ value, prefix = '', suffix = '' }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const digits = Number.isInteger(value) ? 0 : 1
  const format = (n: number) =>
    `${prefix}${n.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })}${suffix}`
  const final = format(value)

  useEffect(() => {
    const node = ref.current
    if (!node || !document.documentElement.classList.contains('ch-motion')) return

    let frame = 0
    const settle = () => {
      node.textContent = final
      node.style.minWidth = ''
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        const start = performance.now()
        let painted = 0
        // Holding the final width keeps the text beside the figure still.
        node.style.minWidth = `${node.offsetWidth}px`
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / DURATION_MS)
          if (t === 1) return settle()
          if (now - painted >= STEP_MS) {
            painted = now
            node.textContent = format(value * (1 - (1 - t) ** 4))
          }
          frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      },
      { rootMargin: '0px 0px -15% 0px' }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      settle()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, final])

  return (
    <>
      <span className="sr-only">{final}</span>
      <span ref={ref} aria-hidden className="inline-block">
        {final}
      </span>
    </>
  )
}
