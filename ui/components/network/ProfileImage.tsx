import Image from 'next/image'
import { useState } from 'react'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import styles from './Network.module.css'

type ProfileImageProps = {
  src?: string
  name: string
  sizes: string
  priority?: boolean
}

/** A profile picture that falls back to the first letter of the name. */
export default function ProfileImage({ src, name, sizes, priority = false }: ProfileImageProps) {
  const [failed, setFailed] = useState(false)
  const url = src ? getIPFSGateway(src) : ''

  if (!url || failed) {
    return (
      <span className={styles.initial} aria-hidden>
        {Array.from(name.trim())[0]?.toUpperCase() ?? ''}
      </span>
    )
  }

  // The name is printed next to the picture, so the picture itself is decorative.
  return (
    <Image
      src={url}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      onError={() => setFailed(true)}
    />
  )
}
