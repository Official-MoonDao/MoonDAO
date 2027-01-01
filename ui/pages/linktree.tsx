import Image from 'next/image'
import Link from 'next/link'
import DirectoryShell from '@/components/directory/DirectoryShell'
import WebsiteHead from '@/components/layout/Head'
import styles from '@/components/layout/LinkTree.module.css'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

type HubLink = {
  name: string
  description: string
  url: string
  icon?: string
  /** HOLD entries stay in source but are not rendered. */
  hidden?: boolean
}

const HUB_LINKS: HubLink[] = [
  {
    name: 'Become a Citizen',
    description: 'Join our network of people working on space',
    url: 'https://moondao.com/join?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-join',
    icon: '/assets/linktree/icon-citizen-96.png',
  },
  {
    name: 'Send Frank to Space',
    description: 'Help fly Frank White, who named the Overview Effect',
    url: 'https://moondao.com/frank?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-frank',
    icon: '/assets/linktree/icon-frank-96.png',
  },
  {
    name: "We secured Frank's seat",
    description: 'The news on his flight to near space',
    url: 'https://moondao.com/updates/frank-white-seat-to-near-space?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-frank-update',
    icon: '/assets/linktree/icon-update-96.png',
  },
  {
    name: 'Events and Town Hall',
    description: 'What’s on, and how to join',
    url: 'https://moondao.com/events?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-events',
    icon: '/assets/linktree/icon-events-96.png',
  },
  {
    name: 'Join our Discord',
    description: 'Talk with the community',
    url: 'https://moondao.com/discord?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-discord',
    icon: '/assets/linktree/icon-discord-96.png',
  },
  {
    name: 'Newsletter',
    description: 'Mission news and event invites',
    url: 'https://moondao.com/join-us?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-newsletter',
    icon: '/assets/linktree/icon-newsletter-96.png',
  },
  // HOLD: not primary buttons on the Instagram hub.
  {
    name: 'Website',
    description: 'MoonDAO home',
    url: 'https://moondao.com',
    hidden: true,
  },
  {
    name: 'Twitter/X',
    description: 'Daily updates and space news',
    url: '/twitter',
    hidden: true,
  },
  {
    name: 'YouTube',
    description: 'Space missions and educational content',
    url: 'https://youtube.com/@officialmoondao',
    hidden: true,
  },
]

export default function LinkTree() {
  const visibleLinks = HUB_LINKS.filter((link) => !link.hidden && link.icon)

  return (
    <>
      <WebsiteHead
        title="Links"
        description="Become a Citizen, follow the mission to fly Frank White, and find MoonDAO events and Discord."
      />
      <DirectoryShell
        title="MoonDAO"
        intro="A community working toward a settlement on the Moon."
        artwork="/assets/home-print/earthrise.webp"
        focus="50% 38%"
      >
        <nav aria-label="MoonDAO links">
          <ul className={styles.list}>
            {visibleLinks.map((link) => (
              <li key={link.url}>
                <Link href={link.url} className={styles.link}>
                  <Image src={link.icon as string} alt="" width={48} height={48} />
                  <span className={styles.words}>
                    <span className={styles.name}>{link.name}</span>
                    <span className={styles.note}>{link.description}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
