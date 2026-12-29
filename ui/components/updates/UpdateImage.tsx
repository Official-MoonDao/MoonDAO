import { useEffect, useRef, useState } from 'react'
import styles from './Updates.module.css'

/** An entry's picture, or nothing if it's missing. The title is next to it. */
export default function UpdateImage({ src, eager }: { src?: string | null; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  const image = useRef<HTMLImageElement>(null)

  // It may have failed before React was listening.
  useEffect(() => {
    if (image.current?.complete && !image.current.naturalWidth) setFailed(true)
  }, [])

  if (!src || failed) return null
  return (
    <div className={styles.image}>
      <img
        ref={image}
        src={src}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
      />
    </div>
  )
}
