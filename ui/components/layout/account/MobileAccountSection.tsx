import { useRouter } from 'next/router'
import { useContext, useId, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { joinHref } from '@/lib/layout/joinHref'
import { ACCOUNT_ACTIONS } from '@/lib/navigation/nav-config'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Chevron from '../Chevron'
import { NavLink } from '../NavLink'
import MembershipLink from './MembershipLink'
import { UserProjectsList } from './UserProjectsList'
import { UserTeamsList } from './UserTeamsList'
import home from '../../home/citizen/CitizenHome.module.css'
import styles from '../SiteNav.module.css'

/**
 * The mobile counterpart to `AccountMenu`: the signed-in user's own profile,
 * teams, projects, and creation actions, kept separate from the public groups
 * below it in the drawer.
 *
 * The two lists sit behind collapsed disclosures on purpose. Each one runs an
 * on-chain role-hat scan when it mounts, and opening the drawer should not be
 * enough to start one — the same reason they are not in the public nav.
 */
export default function MobileAccountSection({ onNavigate }: { onNavigate?: () => void }) {
  const { citizen, isExpired, isLoading } = useContext(CitizenContext)
  const router = useRouter()
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()

  if (!authenticated && !account?.address) {
    if (isLoading || citizen || isExpired) return null
    return (
      <NavLink
        href={joinHref(router.pathname)}
        onClick={onNavigate}
        className={`${home.button} ${styles.drawerJoin}`}
      >
        Join MoonDAO
      </NavLink>
    )
  }

  return (
    <div className={styles.drawerAccount}>
      <h2>Your account</h2>

      <MembershipLink
        className={styles.subLink}
        noteClassName={styles.subNote}
        onNavigate={onNavigate}
      />

      <Fold label="Your teams">
        <UserTeamsList variant="mobile" onNavigate={onNavigate} />
      </Fold>

      <Fold label="Your projects and proposals">
        <UserProjectsList variant="mobile" onNavigate={onNavigate} />
      </Fold>

      {ACCOUNT_ACTIONS.map((action) => (
        <NavLink
          key={action.href}
          href={action.href}
          onClick={onNavigate}
          className={styles.subLink}
        >
          {action.name}
        </NavLink>
      ))}
    </div>
  )
}

function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        className={styles.foldRow}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {label}
        <Chevron size={16} />
      </button>
      {open && (
        <div id={id} className={styles.nested}>
          {children}
        </div>
      )}
    </>
  )
}
