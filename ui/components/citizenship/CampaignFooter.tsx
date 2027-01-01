import Link from 'next/link'
import { ReactNode } from 'react'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import c from '@/components/join/Campaign.module.css'

type CampaignFooterProps = {
  /** Terms that only this page needs. */
  terms?: { href: string; label: string }
  children?: ReactNode
}

/** The legal links, for campaign pages that leave out the site's own footer. */
export default function CampaignFooter({ terms, children }: CampaignFooterProps) {
  return (
    <footer className={c.footer}>
      <div className={`${styles.wrap} ${c.footerRow}`}>
        {children && <p>{children}</p>}
        <Link href="/privacy-policy">Privacy Policy</Link>
        <Link href="/terms-of-service">Terms of Service</Link>
        {terms && <Link href={terms.href}>{terms.label}</Link>}
        <Link href="/privacy-choices">Do Not Sell or Share My Personal Information</Link>
      </div>
    </footer>
  )
}
