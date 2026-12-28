import Image from 'next/image'
import { ReactNode } from 'react'
import styles from './CitizenHome.module.css'

type BackdropProps = {
  src: string
  /** object-position of the artwork. */
  focus?: string
  /** For artwork on the first screen. */
  priority?: boolean
  /** Shading drawn over the artwork to keep text readable. */
  children?: ReactNode
}

/** Full-bleed section artwork. The section needs `styles.print` to stack it below its content. */
export default function Backdrop({
  src,
  focus = '50% 50%',
  priority = false,
  children,
}: BackdropProps) {
  return (
    <div className={styles.backdrop} aria-hidden>
      <Image
        src={src}
        alt=""
        fill
        priority={priority}
        sizes="(max-width: 767px) 200vw, 100vw"
        style={{ objectPosition: focus }}
      />
      {children}
    </div>
  )
}
