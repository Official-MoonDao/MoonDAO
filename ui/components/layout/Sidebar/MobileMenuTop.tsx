import { useRouter } from 'next/router'
import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { joinHref } from '@/lib/layout/joinHref'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import useHideOnScrollDown from '@/lib/utils/hooks/useHideOnScrollDown'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { LogoSidebar } from '../../assets'
import { PrivyConnectWallet } from '../../privy/PrivyConnectWallet'
import { NavLink } from '../NavLink'
import NavSearch from '../NavSearch'
import RetryMembership from '../account/RetryMembership'
import home from '../../home/citizen/CitizenHome.module.css'
import styles from '../SiteNav.module.css'

interface MobileMenuTop {
  setSidebarOpen: Function
  citizenContract: any
}

const MobileMenuTop = ({ setSidebarOpen, citizenContract }: MobileMenuTop) => {
  const router = useRouter()
  const { citizen, isExpired, isLoading, lookupFailed } = useContext(CitizenContext)
  const isVisible = useHideOnScrollDown()
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()
  const isSignedIn = authenticated || !!account?.address

  return (
    <nav className={styles.bar} data-hidden={!isVisible} aria-label="Main">
      <div className={styles.row}>
        <button
          type="button"
          className={`${styles.icon} ${styles.burger}`}
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
            <path
              d="M3.5 7h17M3.5 12h17M3.5 17h11"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <NavLink href="/" aria-label="MoonDAO home" className={styles.logo}>
          <span className={styles.crop} data-signed-in={isSignedIn}>
            <span className={styles.wordmark}>
              <LogoSidebar />
            </span>
          </span>
        </NavLink>
        <div className={`${styles.end} ml-auto`}>
          <NavSearch />
          <div className={styles.wallet}>
            <PrivyConnectWallet type="mobile" citizenContract={citizenContract} />
          </div>
          {!citizen && !isExpired && <RetryMembership short />}
          {!isLoading &&
            !lookupFailed &&
            !citizen &&
            !isExpired &&
            router.pathname !== '/citizen' && (
              <NavLink href={joinHref(router.pathname)} className={`${home.button} ${styles.join}`}>
                Join
              </NavLink>
            )}
        </div>
      </div>
    </nav>
  )
}

export default MobileMenuTop
