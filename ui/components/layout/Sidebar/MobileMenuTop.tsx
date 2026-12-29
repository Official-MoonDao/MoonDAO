import { Bars3BottomLeftIcon } from '@heroicons/react/24/outline'
import { useRouter } from 'next/router'
import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { joinHref } from '@/lib/layout/joinHref'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import useHideOnScrollDown from '@/lib/utils/hooks/useHideOnScrollDown'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { LogoSidebar } from '../../assets'
import { PrivyConnectWallet } from '../../privy/PrivyConnectWallet'
import { NavLink } from '../NavLink'
import NavSearch from '../NavSearch'
import LanguageChange from './LanguageChange'

interface MobileMenuTop {
  setSidebarOpen: Function
  citizenContract: any
}

const MobileMenuTop = ({ setSidebarOpen, citizenContract }: MobileMenuTop) => {
  const router = useRouter()
  const { citizen, isExpired, isLoading, lookupFailed, retryLookup } = useContext(CitizenContext)
  const [retrying, setRetrying] = useState(false)
  const isVisible = useHideOnScrollDown()
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()
  const isSignedIn = authenticated || !!account?.address

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-[9999] border-b border-white/[0.08] bg-dark-cool transition-transform duration-300 ease-in-out focus-within:translate-y-0 ${
        isVisible ? 'translate-y-0' : '-translate-y-full'
      }`}
    >
      <div className="max-w-full mx-auto px-2 sm:px-4">
        <div className="flex items-center justify-between h-16 min-w-0">
          <button
            type="button"
            className="grid h-11 w-11 shrink-0 place-items-center text-white/70 hover:text-white"
            onClick={() => setSidebarOpen(true)}
          >
            <span className="sr-only">Open sidebar</span>
            <Bars3BottomLeftIcon className="h-6 w-6" aria-hidden="true" />
          </button>
          <NavLink
            href="/"
            aria-label="MoonDAO home"
            className="mr-auto flex h-11 shrink-0 items-center"
          >
            {/* Cropped to the mark when the wordmark would crowd the buttons. */}
            <span
              className={`block w-[28px] overflow-hidden py-1 ${
                isSignedIn ? 'min-[480px]:w-[118px]' : 'min-[375px]:w-[118px]'
              }`}
            >
              <span className="block w-[112px] pl-[16px]">
                <LogoSidebar />
              </span>
            </span>
          </NavLink>
          <NavSearch />
          <div className="ml-1 flex min-w-0 items-center gap-2">
            <LanguageChange />
            <div className="min-w-0 max-w-[175px] [&_p]:truncate">
              <PrivyConnectWallet type="mobile" citizenContract={citizenContract} />
            </div>
            {lookupFailed && !citizen && !isExpired && retryLookup && (
              <button
                type="button"
                className="min-h-[44px] text-sm text-moon-gold"
                aria-label="Membership check failed. Retry membership check"
                disabled={retrying}
                onClick={async () => {
                  setRetrying(true)
                  try {
                    await retryLookup()
                  } catch {
                    // The provider retains the failure state and offers another retry.
                  } finally {
                    setRetrying(false)
                  }
                }}
              >
                {retrying ? 'Checking…' : 'Retry'}
              </button>
            )}
            {!isLoading &&
              !lookupFailed &&
              !citizen &&
              !isExpired &&
              router.pathname !== '/citizen' && (
                <NavLink
                  href={joinHref(router.pathname)}
                  className="inline-flex h-11 shrink-0 items-center rounded-full bg-moon-gold px-4 text-sm font-semibold text-[#1c1408]"
                >
                  Join
                </NavLink>
              )}
          </div>
        </div>
      </div>
    </nav>
  )
}

export default MobileMenuTop
