import { useEffect, useRef } from 'react'
import Reveal from './Reveal'
import r from './DaoRocket.module.css'

function RocketPicture({ shut = false }: { shut?: boolean }) {
  const end = shut ? '-shut' : ''
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={`/assets/home-print/rocket-land${end}.webp`} />
      {/* next/image cannot swap crops; these files are pre-sized WebP. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/assets/home-print/rocket-tall${end}.webp`}
        alt={
          shut
            ? ''
            : 'A rocket climbing at dusk with its side cut away, showing the crew, tanks and pipes inside'
        }
        loading="lazy"
        decoding="async"
        className={r.picture}
      />
    </picture>
  )
}

/** The rocket flies in closed, then its hull wipes away: nothing about it is hidden. */
export default function DaoRocket() {
  const hull = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = hull.current
    if (!node) return
    // Waits until most of the rocket is on screen, so slow scrollers see it open too.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        node.dataset.open = 'true'
        observer.disconnect()
      },
      { threshold: 0.7 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <Reveal picture className={r.frame} data-testid="dao-rocket">
      <RocketPicture />
      <div ref={hull} className={r.hull} aria-hidden>
        <RocketPicture shut />
      </div>
    </Reveal>
  )
}
