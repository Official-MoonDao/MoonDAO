import Image from 'next/image'
import Link from 'next/link'
import { useContext } from 'react'
import { useCitizen } from '@/lib/citizen/useCitizen'
import { NAV_GROUPS } from '@/lib/navigation/nav-config'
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

// Support has no top-nav group, so "Submit a Ticket" lives here as a utility link.
const utilityLinks = [
  { text: 'Documentation', href: '/docs', external: false },
  { text: 'Newsletter', href: 'https://news.moondao.com', external: true },
  {
    text: 'Trade $MOONEY',
    href: 'https://app.uniswap.org/#/swap?inputCurrency=ETH&outputCurrency=0x20d4DB1946859E2Adb0e5ACC2eac58047aD41395&chain=mainnet',
    external: true,
  },
  { text: 'Submit a Ticket', href: 'https://moondao.com/discord', external: true },
]

const legalLinks = [
  { text: 'Privacy Policy', href: '/privacy-policy' },
  { text: 'Terms of Service', href: '/terms-of-service' },
  { text: 'Do Not Sell or Share My Personal Information', href: '/privacy-choices' },
]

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

type ExpandedFooterProps = {
  callToActionBody?: string
  callToActionTitle?: string
  callToActionButtonText?: string
  callToActionButtonLink?: string
  hasCallToAction: boolean
  darkBackground?: boolean
  isFullwidth?: boolean
  disclaimerOnly?: boolean
  /** The Moon rising along the bottom edge. Off where the page already ends on the Moon. */
  showHorizon?: boolean
}

export function ExpandedFooter({
  callToActionBody,
  callToActionTitle = 'Join the Network',
  callToActionButtonText = 'Learn More',
  callToActionButtonLink = '/join',
  hasCallToAction = true,
  isFullwidth = true,
  disclaimerOnly = false,
  showHorizon = true,
}: ExpandedFooterProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const isCitizen = useCitizen(selectedChain)

  if (disclaimerOnly) return null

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
            {hasCallToAction ? (
              <div className={styles.signoff}>
                <p className={styles.statement}>{callToActionTitle}</p>
                {callToActionBody && <p className={styles.tagline}>{callToActionBody}</p>}
                <div className={styles.actions}>
                  <Link href={callToActionButtonLink || '/join'} className={styles.button}>
                    {callToActionButtonText}
                    <Arrow className={styles.buttonArrow} />
                  </Link>
                </div>
              </div>
            ) : (
              <div className={styles.signoff}>
                <p className={styles.statement}>The Internet&apos;s Space Program.</p>
                <p className={styles.tagline}>
                  People in 38 countries building a permanent home on the Moon.
                </p>
                <div className={styles.actions}>
                  {!isCitizen && (
                    <Link href="/citizen" className={styles.button}>
                      Become a Citizen
                      <Arrow className={styles.buttonArrow} />
                    </Link>
                  )}
                  <Link
                    href="https://news.moondao.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.quietLink}
                  >
                    Read the newsletter
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* One column per top-nav group, built from the same NAV_GROUPS as the
              bar. Each group's `footerOnly` entries (templates, archives,
              reference pages) are appended here and nowhere else, which keeps
              the bar short without making those pages unreachable. */}
          <nav className={styles.columns} aria-label="Site">
            {NAV_GROUPS.map((group) => (
              <div key={group.name} className={styles.column}>
                <h3 className={styles.columnTitle}>
                  {group.href ? <Link href={group.href}>{group.name}</Link> : group.name}
                </h3>
                <ul className={styles.links}>
                  {[...group.children, ...(group.footerOnly ?? [])].map((link) => (
                    <li key={`${group.name}-${link.href}-${link.name}`}>
                      <Link href={link.href || '#'} className={styles.link}>
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className={styles.middle}>
          <div className={styles.social}>
            <h3 className={styles.socialLabel}>Follow MoonDAO</h3>
            <ul className={styles.socialList}>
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
          <div className={styles.utilities}>
            {utilityLinks.map((link) => (
              <Link
                key={link.text}
                href={link.href}
                className={styles.utilityLink}
                {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {link.text}
              </Link>
            ))}
            <ReportBugButton className={styles.bugButton} />
          </div>
        </div>

        <div className={styles.bottom}>
          <div className={styles.disclaimer}>
            <Disclaimer isCentered={false} />
          </div>
          <div className={styles.legal}>
            <span className={styles.copyright}>© {new Date().getFullYear()} MoonDAO</span>
            {legalLinks.map((link) => (
              <Link key={link.href} href={link.href} className={styles.legalLink}>
                {link.text}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {showHorizon && (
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
