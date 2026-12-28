import { RefObject, useCallback, useEffect, useState } from 'react'
import type { GlobeMethods } from 'react-globe.gl'

export type GlobeView = { lat: number; lng: number; altitude?: number }

/** Camera distance, in globe radii. Network.module.css sizes the loading globe to match. */
export const START_ALTITUDE = 1.8
const CLOSEST = 0.5
const FARTHEST = 2.6

/**
 * What both globes share: it opens on `start`, a swipe up or down and the
 * mouse wheel keep scrolling the page, and it stops drawing while hidden.
 */
export default function useGlobeView(
  globe: RefObject<GlobeMethods | undefined>,
  start: GlobeView,
  hidden: boolean
) {
  const [ready, setReady] = useState(false)

  const onGlobeReady = useCallback(() => {
    if (!globe.current) return
    globe.current.pointOfView({ altitude: START_ALTITUDE, ...start })
    const controls = globe.current.controls()
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.enableZoom = false
    globe.current.renderer().domElement.style.touchAction = 'pan-y'
    setReady(true)
  }, [globe, start])

  useEffect(() => {
    if (!ready || !globe.current) return
    if (hidden) globe.current.pauseAnimation()
    else globe.current.resumeAnimation()
  }, [globe, hidden, ready])

  const zoom = useCallback(
    (factor: number) => {
      if (!globe.current) return
      const { altitude } = globe.current.pointOfView()
      const next = Math.min(FARTHEST, Math.max(CLOSEST, altitude * factor))
      globe.current.pointOfView({ altitude: next }, 300)
    },
    [globe]
  )

  return { ready, onGlobeReady, zoom }
}
