import Link from 'next/link'
import { formatDeadlineCountdown, getJobHref } from '@/lib/jobs/jobMetadata'
import type { RoleSummary } from '@/lib/jobs/roleSummary'
import styles from './RoleList.module.css'

/** Open roles as a plain list. Each row opens the role's own page. */
export default function RoleList({
  roles,
}: {
  roles: (RoleSummary & { owner?: string | null })[]
}) {
  return (
    <ul className={styles.roles}>
      {roles.map((role) => {
        const countdown = role.deadline ? formatDeadlineCountdown(role.deadline) : null
        return (
          <li key={role.id}>
            <Link href={getJobHref(role)} className={styles.role}>
              <h3 className={styles.title}>{role.title}</h3>
              {role.owner && <p className={styles.owner}>{role.owner}</p>}
              {role.details.length > 0 && (
                <p className={styles.details}>{role.details.join(' · ')}</p>
              )}
              {/* Counts days from now, so a cached page can differ by one. */}
              {countdown && (
                <p className={styles.deadline} suppressHydrationWarning>
                  {countdown}
                </p>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
