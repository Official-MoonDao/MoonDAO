import { ReactNode, useEffect, useRef } from 'react'
import p from './CitizenPass.module.css'

/**
 * A holographic membership card. It tilts toward a mouse; on touch screens the foil
 * moves as the page scrolls (CitizenPass.module.css). It lies still under reduced motion.
 */
export default function CitizenPass({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const card = ref.current
    if (!card || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = card.getBoundingClientRect()
        card.style.setProperty('--px', ((event.clientX - box.left) / box.width).toFixed(3))
        card.style.setProperty('--py', ((event.clientY - box.top) / box.height).toFixed(3))
        card.dataset.held = 'true'
      })
    }
    const leave = () => {
      cancelAnimationFrame(frame)
      delete card.dataset.held
      card.style.removeProperty('--px')
      card.style.removeProperty('--py')
    }
    card.addEventListener('pointermove', move)
    card.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      card.removeEventListener('pointermove', move)
      card.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div ref={ref} className={p.holder} data-testid="citizen-pass">
      <div className={p.card}>
        <div className={p.art} aria-hidden>
          <div className={p.scene} />
          <p className={p.mark}>MoonDAO</p>
        </div>
        <div className={p.body}>{children}</div>
        <div className={p.foil} aria-hidden />
        <div className={p.lines} aria-hidden />
        <div className={p.glare} aria-hidden />
      </div>
    </div>
  )
}
