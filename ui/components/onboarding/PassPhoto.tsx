import { useState } from 'react'
import styles from './Pass.module.css'

type PassPhotoProps = {
  src?: string | null
  fallback: string
  alt?: string
}

/** A picture on a pass. A photo saved a moment ago can take a while to load, or be gone. */
export default function PassPhoto({ src, fallback, alt = '' }: PassPhotoProps) {
  const [broken, setBroken] = useState<string | null>(null)
  const shown = src && src !== broken ? src : fallback
  return (
    <img
      src={shown}
      alt={alt}
      onError={() => shown !== fallback && setBroken(shown)}
      className={styles.picture}
    />
  )
}
