import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef, useState } from 'react'
import MOON_LANDINGS from '../../public/react-globe/moon_landings.json'
import type { GlobeView } from '@/lib/globe/useGlobeView'
import { shortPlace } from '@/lib/network/shortPlace'
import { GroupedLocationData } from '@/lib/network/types'
import CitizenPointModal from '../globe/CitizenPointModal'
import GlobeErrorBoundary from '../globe/GlobeErrorBoundary'
import { GlobeLoading } from '../globe/GlobeFrame'
import FlatMap from './FlatMap'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Network.module.css'

const Earth = dynamic(() => import('@/components/globe/Earth'), {
  ssr: false,
  loading: GlobeLoading,
})
const Moon = dynamic(() => import('@/components/globe/Moon'), {
  ssr: false,
  loading: GlobeLoading,
})

const PLACES_SHOWN = 8

const LANDINGS = [...MOON_LANDINGS].sort(
  (a, b) => parseInt(a.date) - parseInt(b.date) || a.label.localeCompare(b.label)
)

type NetworkMapProps = { view: 'earth' | 'moon'; places: GroupedLocationData[] }

/** The globe, sized to its column, with the busiest places as a list beside it. */
export default function NetworkMap({ view, places }: NetworkMapProps) {
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const [selected, setSelected] = useState<GroupedLocationData | null>(null)
  const [landing, setLanding] = useState<(GlobeView & { label: string }) | null>(null)
  // A globe stays mounted once shown: remounting tears down its WebGL context.
  const [seen, setSeen] = useState({ earth: view === 'earth', moon: view === 'moon' })

  useEffect(() => {
    setSeen((was) => (was[view] ? was : { ...was, [view]: true }))
  }, [view])

  useEffect(() => {
    const node = stage.current
    if (!node) return
    const measure = () => setSize(Math.floor(Math.min(node.clientWidth, node.clientHeight)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const busiest = useMemo(
    () =>
      places
        .filter((place) => place.citizens.length > 1)
        .sort((a, b) => b.citizens.length - a.citizens.length)
        .slice(0, PLACES_SHOWN),
    [places]
  )

  return (
    <div className={styles.map}>
      <div ref={stage} className={styles.globe}>
        {seen.earth && (
          <div className={styles.view} data-view="earth" hidden={view !== 'earth'}>
            <GlobeErrorBoundary fallback={<FlatMap places={places} onSelect={setSelected} />}>
              {size > 0 ? (
                <Earth
                  places={places}
                  size={size}
                  hidden={view !== 'earth'}
                  onSelect={setSelected}
                />
              ) : (
                <GlobeLoading />
              )}
            </GlobeErrorBoundary>
          </div>
        )}
        {seen.moon && size > 0 && (
          <div className={styles.view} data-view="moon" hidden={view !== 'moon'}>
            <GlobeErrorBoundary>
              <Moon size={size} hidden={view !== 'moon'} focus={landing} />
            </GlobeErrorBoundary>
          </div>
        )}
      </div>

      {view === 'earth' ? (
        <div className={styles.places}>
          <h2 className={home.title}>Where Citizens live</h2>
          <p className={styles.mapHint}>Select a place, or a light on the map, to meet them.</p>
          <ul>
            {busiest.map((place) => (
              <li key={`${place.lat},${place.lng}`}>
                <button type="button" onClick={() => setSelected(place)}>
                  <span>{shortPlace(place.formattedAddress)}</span>
                  <span className={styles.placeCount}>{place.citizens.length}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={styles.places}>
          <h2 className={home.title}>Moon landing sites</h2>
          <p className={styles.mapHint}>Select a mission to turn the Moon to it.</p>
          <ul className={styles.landings}>
            {LANDINGS.map((site) => (
              <li key={site.label}>
                <button
                  type="button"
                  aria-pressed={landing?.label === site.label}
                  onClick={() => setLanding({ ...site })}
                >
                  <span>{site.label}</span>
                  <span className={styles.placeCount}>{parseInt(site.date)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selected && (
        <CitizenPointModal selectedPoint={selected} setEnabled={() => setSelected(null)} />
      )}
    </div>
  )
}
