import Link from 'next/link'
import type { DashboardProps } from '@/lib/dashboard/types'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import d from './Dashboard.module.css'

/** Where everything else lives. */
export default function Explore({ counts }: { counts: DashboardProps['counts'] }) {
  const links = [
    { href: '/map', name: 'Citizens', count: counts.citizens },
    { href: '/network?tab=teams', name: 'Teams', count: counts.teams },
    { href: '/projects', name: 'Projects', count: counts.activeProjects },
    { href: '/jobs', name: 'Jobs', count: counts.jobs },
    { href: '/marketplace', name: 'Marketplace', count: 0 },
    { href: '/contributions#standings', name: 'Top builders', count: 0 },
  ]
  return (
    <nav aria-labelledby="explore-heading" data-cta-location="dashboard-explore">
      <h2 id="explore-heading" className={styles.title}>
        Explore MoonDAO
      </h2>
      <p className={`${styles.body} mt-2`}>
        {counts.countries > 0
          ? `People in ${counts.countries} countries, working toward a permanent home on the Moon.`
          : 'People around the world, working toward a permanent home on the Moon.'}
      </p>
      <ul className={d.explore}>
        {links.map(({ href, name, count }) => (
          <li key={href}>
            <Link href={href} className={d.exploreLink}>
              <span>{name}</span>
              {count > 0 && <span className={d.exploreCount}>{count.toLocaleString('en-US')}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
