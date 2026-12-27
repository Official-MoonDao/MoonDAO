import Link from 'next/link'
import type { DashboardProps } from '@/lib/dashboard/types'
import d from './Dashboard.module.css'

/** The way to everything else. */
export default function Explore({
  counts,
  inviteReward,
}: {
  counts: DashboardProps['counts']
  inviteReward: string | null
}) {
  const links = [
    { href: '/map', name: 'Citizens', note: counts.citizens },
    { href: '/network?tab=teams', name: 'Teams', note: counts.teams },
    { href: '/projects', name: 'Projects', note: counts.activeProjects },
    { href: '/jobs', name: 'Jobs', note: counts.jobs },
    { href: '/marketplace', name: 'Marketplace' },
    { href: '/contributions#standings', name: 'Top builders' },
    { href: '/quests', name: 'Quests' },
    { href: '/invite', name: 'Invite a friend', note: inviteReward && `Get ${inviteReward}` },
  ]
  return (
    <nav className={d.explore} aria-label="Explore MoonDAO" data-cta-location="dashboard-explore">
      <h2 className={d.sectionTitle}>Explore</h2>
      <ul className={d.exploreList}>
        {links.map(({ href, name, note }) => (
          <li key={href}>
            <Link href={href} className={d.exploreLink}>
              <span>{name}</span>
              {note ? <span className={d.note}>{note}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
