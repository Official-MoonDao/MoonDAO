import { ReactNode } from 'react'
import styles from './Profile.module.css'

type ProfileLinkProps = { href: string; label: string; icon: ReactNode }

/** A contact link that says where it goes. */
export default function ProfileLink({ href, label, icon }: ProfileLinkProps) {
  return (
    <a href={href} className={styles.chip} target="_blank" rel="noopener noreferrer">
      {icon}
      {label}
    </a>
  )
}
