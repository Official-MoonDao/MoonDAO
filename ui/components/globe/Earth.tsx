import { memo, useCallback, useRef } from 'react'
import ReactDOMServer from 'react-dom/server'
import Globe, { GlobeMethods } from 'react-globe.gl'
import useGlobeView from '@/lib/globe/useGlobeView'
import { GroupedLocationData } from '@/lib/network/types'
import CitizenPointLabel from './CitizenPointLabel'
import GlobeFrame from './GlobeFrame'

type EarthProps = {
  places: GroupedLocationData[]
  size: number
  hidden: boolean
  onSelect: (place: GroupedLocationData) => void
}

const START = { lat: 34, lng: -92 }

const pointLabel = (d: any) =>
  ReactDOMServer.renderToString(
    <CitizenPointLabel formattedAddress={d.formattedAddress} citizens={d.citizens} />
  )
// Busier places are wider, up to a cap so neighbors stay apart.
const pointRadius = (d: any) => Math.min(1.5, 0.5 + 0.22 * Math.sqrt(d.citizens.length))

function Earth({ places, size, hidden, onSelect }: EarthProps) {
  const globe = useRef<GlobeMethods | undefined>()
  const { ready, onGlobeReady, zoom } = useGlobeView(globe, START, hidden)
  const select = useCallback((d: any) => onSelect(d), [onSelect])

  return (
    <GlobeFrame ready={ready} zoom={zoom}>
      <Globe
        ref={globe}
        width={size}
        height={size}
        backgroundColor="#00000000"
        globeImageUrl="/react-globe/earth-print.webp"
        atmosphereColor="#8fa2ff"
        atmosphereAltitude={0.13}
        pointsData={places}
        pointAltitude={0.012}
        pointColor={() => '#ffce5c'}
        pointRadius={pointRadius}
        pointResolution={20}
        pointLabel={pointLabel}
        onPointClick={select}
        onGlobeReady={onGlobeReady}
        animateIn={false}
      />
    </GlobeFrame>
  )
}

export default memo(Earth)
