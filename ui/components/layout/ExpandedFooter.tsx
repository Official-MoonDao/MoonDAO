import Image from 'next/image'
import Link from 'next/link'
import { useContext, useId, useState } from 'react'
import { useCitizen } from '@/lib/citizen/useCitizen'
import { NAV_GROUPS, type NavGroup } from '@/lib/navigation/nav-config'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import {
  DiscordIcon,
  TwitterIcon,
  InstagramIcon,
  LinkedinIcon,
  GithubIcon,
  YoutubeIcon,
  CoinMarketCapIcon,
  LogoSidebar,
} from '@/components/assets'
import Disclaimer from './Disclaimer'
import ReportBugButton from './ReportBugButton'
import styles from './ExpandedFooter.module.css'

type SocialLink = {
  href: string
  label: string
  icon: React.ReactNode
}

const socialLinks: SocialLink[] = [
  { href: 'https://x.com/OfficialMoonDAO', label: 'X (Twitter)', icon: <TwitterIcon /> },
  { href: 'https://moondao.com/discord', label: 'Discord', icon: <DiscordIcon /> },
  { href: 'https://www.youtube.com/@officialmoondao', label: 'YouTube', icon: <YoutubeIcon /> },
  {
    href: 'https://www.instagram.com/official_moondao/',
    label: 'Instagram',
    icon: <InstagramIcon />,
  },
  { href: 'https://www.linkedin.com/company/moondao', label: 'LinkedIn', icon: <LinkedinIcon /> },
  { href: 'https://github.com/Official-MoonDao', label: 'GitHub', icon: <GithubIcon /> },
  {
    href: 'https://coinmarketcap.com/currencies/mooney/',
    label: 'CoinMarketCap',
    icon: <CoinMarketCapIcon />,
  },
]

const legalLinks = [
  { text: 'Privacy Policy', href: '/privacy-policy' },
  { text: 'Terms of Service', href: '/terms-of-service' },
]

/** The opt-out icon the California regulations pair with the "Your Privacy Choices" link. */
function PrivacyChoicesIcon() {
  return (
    <svg width="28" height="13" viewBox="0 0 30 14" aria-hidden>
      <rect x="0.5" y="0.5" width="29" height="13" rx="6.5" fill="#fff" stroke="#06f" />
      <path d="M17.2 0.5h5.8a6.5 6.5 0 0 1 0 13h-9.2z" fill="#06f" />
      <path d="m6 7.2 2.3 2.4 4-5.2" fill="none" stroke="#06f" strokeWidth="1.6" />
      <path d="m19.8 4.6 4.8 4.8m0-4.8-4.8 4.8" stroke="#fff" strokeWidth="1.6" />
    </svg>
  )
}

function Arrow({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

/** A column of links. On phones it folds up behind its heading. */
function FooterGroup({ group }: { group: NavGroup }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={styles.column} data-open={open}>
      <h3 className={styles.columnTitle}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {group.name}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="m6 9 6 6 6-6"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <span className={styles.columnName}>
          {group.href ? <Link href={group.href}>{group.name}</Link> : group.name}
        </span>
      </h3>
      <ul id={id} className={styles.links}>
        {[...group.children, ...(group.footerOnly ?? [])].map((link) => (
          <li key={`${link.href}-${link.name}`}>
            <Link href={link.href || '#'} className={styles.link}>
              {link.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

type ExpandedFooterProps = {
  callToActionBody?: string
  callToActionTitle?: string
  callToActionButtonText?: string
  callToActionButtonLink?: string
  hasCallToAction: boolean
  darkBackground?: boolean
  isFullwidth?: boolean
  disclaimerOnly?: boolean
  /** For a page that ends on its own invitation and Moon: leaves both out here. */
  followsClosing?: boolean
}

export function ExpandedFooter({
  callToActionBody,
  callToActionTitle = 'Join the Network',
  callToActionButtonText = 'Learn More',
  callToActionButtonLink = '/join',
  hasCallToAction = true,
  isFullwidth = true,
  disclaimerOnly = false,
  followsClosing = false,
}: ExpandedFooterProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const isCitizen = useCitizen(selectedChain)

  if (disclaimerOnly) return null

  const signoff = hasCallToAction
    ? {
        title: callToActionTitle,
        body: callToActionBody,
        button: { text: callToActionButtonText, href: callToActionButtonLink || '/join' },
      }
    : followsClosing
    ? null
    : {
        title: "The Internet's Space Program.",
        body: undefined,
        button: isCitizen ? null : { text: 'Become a Citizen', href: '/citizen' },
      }

  return (
    <footer
      id="expanded-menu"
      className={styles.footer}
      data-variant={isFullwidth ? 'full' : 'inset'}
    >
      <div id="expanded-menu-container" className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.brand}>
            <Link href="/" className={styles.logo} aria-label="MoonDAO home">
              {/* LogoSidebar is scaled 120% and pulled left; the padding puts its
                  mark back on the text edge. */}
              <span className="block w-[162px] pl-[18px]">
                <LogoSidebar />
              </span>
            </Link>
            {signoff && (
              <div className={styles.signoff}>
                <p className={styles.statement}>{signoff.title}</p>
                {signoff.body && <p className={styles.tagline}>{signoff.body}</p>}
                {signoff.button && (
                  <Link href={signoff.button.href} className={styles.button}>
                    {signoff.button.text}
                    <Arrow className={styles.buttonArrow} />
                  </Link>
                )}
              </div>
            )}
            <ul className={styles.socialList} aria-label="Follow MoonDAO">
              {socialLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.socialLink}
                    aria-label={link.label}
                    title={link.label}
                  >
                    {link.icon}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* One column per top-nav group, built from the same NAV_GROUPS as the
              bar. Each group's `footerOnly` entries (templates, archives,
              reference pages) are appended here and nowhere else, which keeps
              the bar short without making those pages unreachable. */}
          <nav className={styles.columns} aria-label="Site">
            {NAV_GROUPS.map((group) => (
              <FooterGroup key={group.name} group={group} />
            ))}
          </nav>
        </div>

        <div className={styles.bottom}>
          <div className={styles.disclaimer}>
            <Disclaimer isCentered={false} />
          </div>
          <div className={styles.legal}>
            {/* Around New Year, a page built in one year can open in the other. */}
            <span className={styles.copyright} suppressHydrationWarning>
              © {new Date().getFullYear()} MoonDAO
            </span>
            {legalLinks.map((link) => (
              <Link key={link.href} href={link.href} className={styles.legalLink}>
                {link.text}
              </Link>
            ))}
            <Link
              href="/privacy-choices"
              className={`${styles.legalLink} inline-flex items-center gap-2`}
            >
              Your Privacy Choices
              <PrivacyChoicesIcon />
            </Link>
            <ReportBugButton className={styles.bugLink} />
          </div>
        </div>
      </div>

      {!followsClosing && (
        <div className={styles.horizon} aria-hidden>
          <div className={styles.horizonMoon}>
            <Image
              src="/assets/home-moon/moon-full.webp"
              alt=""
              fill
              sizes="(min-width: 1368px) 2600px, (min-width: 768px) 190vw, 760px"
            />
          </div>
        </div>
      )}
    </footer>
  )
}
