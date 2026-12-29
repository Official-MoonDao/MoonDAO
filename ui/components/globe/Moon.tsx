import { memo, useEffect, useRef } from 'react'
import Globe, { GlobeMethods } from 'react-globe.gl'
import useGlobeView, { GlobeView } from '@/lib/globe/useGlobeView'
import MOON_LANDINGS from '../../public/react-globe/moon_landings.json'
import GlobeFrame from './GlobeFrame'

type MoonProps = {
  size: number
  hidden: boolean
  /** Turns to this spot when it changes. */
  focus: GlobeView | null
}

const START = { lat: 8, lng: 5 }

function Moon({ size, hidden, focus }: MoonProps) {
  const globe = useRef<GlobeMethods | undefined>()
  const { ready, onGlobeReady, zoom } = useGlobeView(globe, START, hidden)

  useEffect(() => {
    if (!ready || !focus) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    globe.current?.pointOfView({ lat: focus.lat, lng: focus.lng, altitude: 1 }, still ? 0 : 900)
  }, [focus, ready])

  return (
    <GlobeFrame ready={ready} zoom={zoom}>
      <Globe
        ref={globe}
        width={size}
        height={size}
        backgroundColor="#00000000"
        // 8192px wide: at 4096 the craters go soft at the closest zoom.
        globeImageUrl="/react-globe/lunar_surface.webp"
        bumpImageUrl="/react-globe/lunar_bumpmap.jpg"
        showAtmosphere={false}
        labelText="label"
        labelSize={1.6}
        labelDotRadius={0.55}
        labelsData={MOON_LANDINGS}
        labelColor={() => '#ffce5c'}
        labelResolution={3}
        onGlobeReady={onGlobeReady}
        animateIn={false}
      />
    </GlobeFrame>
  )
}

export default memo(Moon)
