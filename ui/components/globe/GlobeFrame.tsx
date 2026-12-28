import { ReactNode } from 'react'
import styles from '../network/Network.module.css'

type GlobeFrameProps = { ready: boolean; zoom: (factor: number) => void; children: ReactNode }

/** The globe once it has drawn, over a plain one until then, with zoom buttons. */
export default function GlobeFrame({ ready, zoom, children }: GlobeFrameProps) {
  return (
    <>
      {!ready && <GlobeLoading />}
      <div className={styles.canvas} data-ready={ready}>
        {children}
      </div>
      {ready && (
        <div className={styles.zoom}>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(0.7)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 0.7)}>
            &minus;
          </button>
        </div>
      )}
    </>
  )
}

export function GlobeLoading() {
  return (
    <div className={styles.globeLoading} role="status">
      <span>Loading the globe</span>
    </div>
  )
}
