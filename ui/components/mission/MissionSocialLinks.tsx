import { GlobeAltIcon } from '@heroicons/react/24/outline'
import { ReactNode } from 'react'
import { socialLink, webHref } from '@/lib/utils/profileLinks'
import { getLinkLabel } from '@/lib/utils/socialLinks'
import ProfileLink from '@/components/profile/ProfileLink'
import { TwitterIcon } from '../assets'
import CommunicationsIcon from '../layout/CommunicationsIcon'
import styles from './Mission.module.css'

type SocialLinksProps = {
  socials: {
    communications?: string
    twitter?: string
    website?: string
    discord?: string
    socialLink?: string
    infoUri?: string
  }
  className?: string
}

const SERVICES = ['Discord', 'LinkedIn', 'Twitter', 'Telegram', 'GitHub', 'Medium', 'YouTube']

/** Known services go by name, the rest by their address: "frankwhiteauthor.com". */
function linkName(href: string) {
  const label = getLinkLabel(href)
  return SERVICES.includes(label) ? label : new URL(href).hostname.replace(/^www\./, '')
}

/** Links a team added. People typed these, so only real web addresses are shown. */
export default function MissionSocialLinks({ socials, className = '' }: SocialLinksProps) {
  const links: { href: string; label: string; icon: ReactNode }[] = []

  const add = (stored: string | undefined, icon: (href: string) => ReactNode) => {
    const href = webHref(stored)
    // Teams often paste the same address into two fields.
    if (!href || links.some((link) => link.href === href)) return
    links.push({ href, label: linkName(href), icon: icon(href) })
  }
  const talk = (href: string) => <CommunicationsIcon url={href} size={18} />
  const globe = () => <GlobeAltIcon height={18} width={18} />

  add(socials.communications, talk)
  add(socials.discord, talk)
  const x = socialLink('twitter', socials.twitter)
  if (x) links.push({ ...x, icon: <TwitterIcon /> })
  add(socials.website, globe)
  add(socials.socialLink, talk)
  add(socials.infoUri, globe)

  if (links.length === 0) return null

  return (
    <div className={`${styles.links} ${className}`}>
      {links.map((link) => (
        <ProfileLink key={link.href} {...link} />
      ))}
    </div>
  )
}
