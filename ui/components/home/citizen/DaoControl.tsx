import { useEffect, useRef } from 'react'
import Reveal from './Reveal'
import c from './DaoControl.module.css'

/**
 * Mission control under an open sky; its screens power on once most of it is in view.
 * Photo: NASA, Artemis I flight controllers in Houston, graded and set under a drawn sky.
 */
export default function DaoControl() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        node.dataset.on = 'true'
        observer.disconnect()
      },
      { threshold: 0.6 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <Reveal picture>
      <div ref={ref} className={c.frame} data-testid="dao-control">
        <picture>
          <source media="(min-width: 768px)" srcSet="/assets/home-print/control-land.webp" />
          {/* next/image cannot swap crops; these files are pre-sized WebP. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/home-print/control-tall.webp"
            alt="Flight controllers at rows of glowing screens. Behind them rises a Moon that is half photograph, half computer network."
            loading="lazy"
            decoding="async"
            className={c.picture}
          />
        </picture>
      </div>
    </Reveal>
  )
}
