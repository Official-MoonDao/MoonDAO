import { useEffect, useState } from 'react'

/**
 * True when a scroll-held stage should pin: motion allowed, overflow: clip
 * supported (see pages/index.tsx) and a wide enough screen. Everyone else gets
 * the plain stack. Mirrors the `html.ch-pin` CSS gate.
 */
export default function usePinnedMotion(minWidth = 0) {
  const [pinned, setPinned] = useState(false)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const wide = window.matchMedia(`(min-width: ${minWidth}px)`)
    const clip = !!window.CSS?.supports('overflow', 'clip')
    const update = () => setPinned(clip && motion.matches && wide.matches)
    update()
    motion.addEventListener('change', update)
    wide.addEventListener('change', update)
    return () => {
      motion.removeEventListener('change', update)
      wide.removeEventListener('change', update)
    }
  }, [minWidth])

  return pinned
}
