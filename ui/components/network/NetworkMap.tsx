import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef, useState } from 'react'
import { shortPlace } from '@/lib/network/shortPlace'
import { GroupedLocationData } from '@/lib/network/types'
import CitizenPointModal from '../globe/CitizenPointModal'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Network.module.css'

const Earth = dynamic(() => import('@/components/globe/Earth'), { ssr: false })
const Moon = dynamic(() => import('@/components/globe/Moon'), { ssr: false })

const PLACES_SHOWN = 8

type NetworkMapProps = { view: 'earth' | 'moon'; places: GroupedLocationData[] }

/** The globe, sized to its column, with the busiest places as a list beside it. */
export default function NetworkMap({ view, places }: NetworkMapProps) {
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const [selected, setSelected] = useState<GroupedLocationData | null>(null)
  // A globe stays mounted once shown: remounting tears down its WebGL context.
  const [moonSeen, setMoonSeen] = useState(view === 'moon')

  useEffect(() => {
    if (view === 'moon') setMoonSeen(true)
  }, [view])

  useEffect(() => {
    const node = stage.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) =>
      setSize(Math.floor(Math.min(entry.contentRect.width, entry.contentRect.height)))
    )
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
    <div className={styles.map} data-view={view}>
      <div ref={stage} className={styles.globe}>
        {size > 0 && (
          <>
            <div hidden={view !== 'earth'}>
              <Earth pointsData={places} width={size} height={size} pointColor="#ffce5c" />
            </div>
            {moonSeen && (
              <div hidden={view !== 'moon'}>
                <Moon width={size} height={size} />
              </div>
            )}
          </>
        )}
      </div>

      {view === 'earth' ? (
        <div className={styles.places}>
          <h2 className={home.title}>Where Citizens live</h2>
          <p className={styles.mapHint}>Select a place, or a light on the globe, to meet them.</p>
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
          <p className={styles.mapHint}>Drag the globe to see the far side.</p>
        </div>
      )}

      {selected && (
        <CitizenPointModal selectedPoint={selected} setEnabled={() => setSelected(null)} />
      )}
    </div>
  )
}
