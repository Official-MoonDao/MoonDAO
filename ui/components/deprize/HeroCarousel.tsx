// Featured markets at the top of /deprize. Every slide stays mounted so its
// market keeps reporting positions; `shown` turns true the first time a slide
// is visible, which is when it may start its chart's log scan.
import { useEffect, useState, type ReactNode } from 'react'
import { TOUCH } from '@/components/deprize/detail/primitives'
import p from './Prize.module.css'

export type HeroSlide = { key: string; render: (shown: boolean) => ReactNode }

export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0)
  const [seen, setSeen] = useState<Set<string>>(() => new Set())
  const count = slides.length
  const current = Math.min(index, Math.max(0, count - 1))
  const currentKey = slides[current]?.key

  useEffect(() => {
    if (!currentKey) return
    setSeen((prev) => (prev.has(currentKey) ? prev : new Set(prev).add(currentKey)))
  }, [currentKey])

  if (count === 0) return null
  const go = (delta: number) => setIndex((current + delta + count) % count)

  return (
    <section aria-label="Featured markets">
      {slides.map((slide, i) => (
        <div key={slide.key} hidden={i !== current}>
          {slide.render(i === current || seen.has(slide.key))}
        </div>
      ))}
      {count > 1 && (
        <div className={p.steps}>
          <button type="button" onClick={() => go(-1)} className={`${p.small} ${TOUCH}`}>
            Previous
          </button>
          <button type="button" onClick={() => go(1)} className={`${p.small} ${TOUCH}`}>
            Next
          </button>
          <span role="status">
            Market {current + 1} of {count}
          </span>
        </div>
      )}
    </section>
  )
}
