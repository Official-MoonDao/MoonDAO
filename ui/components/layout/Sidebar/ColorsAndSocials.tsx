import { DiscordIcon, TwitterIcon, GithubIcon } from '../../assets'
import styles from '../SiteNav.module.css'

const LINKS = [
  { href: 'https://moondao.com/discord', label: 'MoonDAO on Discord', icon: <DiscordIcon /> },
  { href: 'https://x.com/OfficialMoonDAO', label: 'MoonDAO on X', icon: <TwitterIcon /> },
  { href: 'https://github.com/Official-MoonDao', label: 'MoonDAO on GitHub', icon: <GithubIcon /> },
]

const ColorsAndSocials = () => (
  <div className={styles.socials}>
    {LINKS.map((link) => (
      <a
        key={link.href}
        href={link.href}
        className={styles.icon}
        aria-label={link.label}
        target="_blank"
        rel="noreferrer"
      >
        {link.icon}
      </a>
    ))}
  </div>
)

export default ColorsAndSocials
