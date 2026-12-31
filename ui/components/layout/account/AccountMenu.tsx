import { useRouter } from 'next/router'
import { useContext, useEffect, useRef, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { ownerView } from '@/lib/citizen/privateProfile/client'
import { joinHref } from '@/lib/layout/joinHref'
import { moveMenuFocus } from '@/lib/layout/menuKeys'
import { ACCOUNT_ACTIONS } from '@/lib/navigation/nav-config'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Chevron from '../Chevron'
import IPFSRenderer from '../IPFSRenderer'
import { NavLink } from '../NavLink'
import MembershipLink from './MembershipLink'
import { UserProjectsList } from './UserProjectsList'
import { UserTeamsList } from './UserTeamsList'
import home from '../../home/citizen/CitizenHome.module.css'
import styles from '../SiteNav.module.css'

/**
 * Everything that belongs to the signed-in user: their profile, their teams,
 * their projects, and the two actions that create more of either.
 *
 * These used to be scattered through the public nav — "Your Profile" inside a
 * Citizens menu, "Your Teams" below Jobs and Marketplace — where a logged-out
 * visitor saw the headings for them and a logged-in one had to hunt. Gathering
 * them behind the avatar also keeps the on-chain hat scans that back the two
 * lists out of the public bar; they only run once this menu is opened.
 */
export default function AccountMenu() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const { citizen } = useContext(CitizenContext)
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()

  const isSignedIn = authenticated || !!account?.address

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    const close = () => setOpen(false)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (container.current?.contains(document.activeElement)) button.current?.focus()
      setOpen(false)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    router.events.on('routeChangeComplete', close)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      router.events.off('routeChangeComplete', close)
    }
  }, [open, router.events])

  // Signed out, this is the bar's primary call to action. Hide it on /citizen so
  // we don't send people backward out of the signup wizard.
  if (!isSignedIn) {
    if (router.pathname === '/citizen') return null
    return (
      <NavLink href={joinHref(router.pathname)} className={`${home.button} ${styles.join}`}>
        Join
      </NavLink>
    )
  }

  const photo = ownerView(citizen)?.metadata?.image
  const close = () => setOpen(false)

  return (
    <div
      className={styles.account}
      ref={container}
      onKeyDown={(event) => {
        if (open && moveMenuFocus(menu.current, event.key)) event.preventDefault()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label="Account menu"
        className={styles.avatar}
      >
        <span className={styles.photo}>
          <PersonIcon />
          {photo && <IPFSRenderer key={photo} src={photo} width={40} height={40} alt="" />}
        </span>
        <Chevron />
      </button>

      {open && (
        <div
          id="account-menu"
          ref={menu}
          className={`${styles.menu} ${styles.accountMenu}`}
          data-testid="account-menu"
        >
          <MembershipLink className={styles.item} noteClassName={styles.note} onNavigate={close} />

          <div className={styles.section}>
            <h2 className={styles.sectionTitle}>Your teams</h2>
            <UserTeamsList variant="desktop" onNavigate={close} />
          </div>

          <div className={styles.section}>
            <h2 className={styles.sectionTitle}>Your projects and proposals</h2>
            <UserProjectsList variant="desktop" onNavigate={close} />
          </div>

          <div className={styles.section}>
            {ACCOUNT_ACTIONS.map((action) => (
              <NavLink key={action.href} href={action.href} className={styles.item} onClick={close}>
                {action.name}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Sits behind the picture, so it shows when there is none or it doesn't load. */
function PersonIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="15.5" r="6" fill="currentColor" opacity="0.85" />
      <path d="M8 36c1-8 6-11.5 12-11.5S31 28 32 36z" fill="currentColor" opacity="0.85" />
    </svg>
  )
}
