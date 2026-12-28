import { shortPlace } from '@/lib/network/shortPlace'
import { GroupedLocationData } from '@/lib/network/types'
import styles from './Network.module.css'

type FlatMapProps = {
  places: GroupedLocationData[]
  onSelect: (place: GroupedLocationData) => void
}

// The picture is cropped to these latitudes. Citizens who gave no location are
// placed on Antarctica, so the crop leaves them off.
const NORTH = 84
const SOUTH = -58

/** The same Earth unrolled, for browsers that can't draw the globe. */
export default function FlatMap({ places, onSelect }: FlatMapProps) {
  // Busiest last, so their dots sit on top.
  const shown = places
    .filter((place) => place.lat > SOUTH)
    .sort((a, b) => a.citizens.length - b.citizens.length)

  return (
    <div className={styles.flat}>
      {shown.map((place) => (
        <button
          key={`${place.lat},${place.lng}`}
          type="button"
          title={shortPlace(place.formattedAddress)}
          aria-label={`${shortPlace(place.formattedAddress)}, ${place.citizens.length}`}
          onClick={() => onSelect(place)}
          style={{
            left: `${((place.lng + 180) / 360) * 100}%`,
            top: `${((NORTH - place.lat) / (NORTH - SOUTH)) * 100}%`,
          }}
        />
      ))}
    </div>
  )
}
