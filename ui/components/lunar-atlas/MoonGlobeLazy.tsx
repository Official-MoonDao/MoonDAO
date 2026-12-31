// Lazy, client-only mount of the R3F Moon globe. three.js/R3F cannot
// server-render, so MoonGlobe is dynamically imported with ssr:false and only
// mounted once its container scrolls into view. Once mounted it never unmounts
// (avoids tearing down the GL context), mirroring the app's LazyMoon pattern.
import { CubeTransparentIcon } from '@heroicons/react/24/outline'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { startTransition, useEffect, useRef, useState } from 'react'
import { raceStill } from '@/lib/lunar-atlas/raceStills'
import { TOUR_POSTER } from '@/lib/moonbase-tour/stops'
import useTourRenderMode from '@/components/moonbase/tour/useTourRenderMode'
import type { MoonGlobeProps } from './MoonGlobe'
import styles from './MoonGlobeLazy.module.css'

const MoonGlobe = dynamic(() => import('./MoonGlobe'), {
  ssr: false,
  loading: () => <GlobeFallback />,
})

function GlobeFallback() {
  return (
    <div className={styles.poster}>
      <div className={`${styles.free} ${styles.waiting}`}>
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-white/70" />
        <span>Building the base…</span>
      </div>
    </div>
  )
}

function GlobePoster({ raceId, onOpen }: { raceId?: string | null; onOpen: () => void }) {
  const race = raceStill(raceId)
  const still = race ?? TOUR_POSTER
  return (
    <div className={`${styles.poster} ${race ? styles.race : ''}`}>
      <div className={styles.picture}>
        <Image
          key={still}
          src={still}
          alt=""
          fill
          priority
          sizes="100vw"
          className={styles.still}
        />
      </div>
      <div className={styles.free}>
        <button type="button" onClick={onOpen} className={styles.open}>
          <CubeTransparentIcon aria-hidden strokeWidth={1.75} />
          Open in 3D
        </button>
      </div>
    </div>
  )
}

export default function MoonGlobeLazy({
  posterOnLowPower = false,
  onLiveChange,
  ...props
}: MoonGlobeProps & {
  /** Phones, low-core machines and reduced motion get a still until asked. */
  posterOnLowPower?: boolean
  /** Whether this is the 3D scene. A still can't be scrubbed through the years. */
  onLiveChange?: (live: boolean) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [hasMounted, setHasMounted] = useState(false)
  // Headless CI / Playwright has no usable WebGL; ?noglobe=1 keeps the
  // fallback so the race panel and odds bridge can still be smoke-tested.
  const [skipGlobe, setSkipGlobe] = useState(false)
  const renderMode = useTourRenderMode()
  const [openedByUser, setOpenedByUser] = useState(false)
  const showPoster = posterOnLowPower && renderMode === 'still' && !openedByUser
  const awaitingMode = posterOnLowPower && renderMode === null

  useEffect(() => {
    try {
      setSkipGlobe(new URLSearchParams(window.location.search).has('noglobe'))
    } catch {
      /* ignore */
    }
  }, [])

  const live = skipGlobe || !(showPoster || awaitingMode)
  useEffect(() => onLiveChange?.(live), [live, onLiveChange])

  useEffect(() => {
    if (hasMounted || skipGlobe || showPoster || awaitingMode) return
    const el = containerRef.current
    if (!el) return

    let cancelled = false
    let mountTimer: ReturnType<typeof setTimeout> | undefined

    // Mount immediately if already visible; otherwise wait for intersection.
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        observer.disconnect()
        // IntersectionObserver can fire synchronously from observe() inside
        // this effect — i.e. during React's hydration passive-effects flush.
        // Mounting a next/dynamic boundary in that same turn races dehydrated
        // Suspense siblings. Defer to a macrotask, then mark as a transition.
        mountTimer = setTimeout(() => {
          if (cancelled) return
          startTransition(() => setHasMounted(true))
        }, 0)
      },
      { rootMargin: '200px' }
    )
    observer.observe(el)
    return () => {
      cancelled = true
      observer.disconnect()
      if (mountTimer) clearTimeout(mountTimer)
    }
  }, [hasMounted, skipGlobe, showPoster, awaitingMode])

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Moon Base Zero, interactive 3D map of the lunar south pole base"
      className="h-full w-full bg-[#03040a]"
    >
      {hasMounted && !skipGlobe ? (
        <MoonGlobe {...props} />
      ) : showPoster && !skipGlobe ? (
        <GlobePoster raceId={props.selectedRaceId} onOpen={() => setOpenedByUser(true)} />
      ) : (
        <GlobeFallback />
      )}
    </div>
  )
}
