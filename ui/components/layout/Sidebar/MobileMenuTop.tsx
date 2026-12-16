import { Bars3BottomLeftIcon } from '@heroicons/react/24/outline'
import { useRouter } from 'next/router'
import { useContext, useState, useEffect } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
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
  const [isVisible, setIsVisible] = useState(true)
  const [lastScrollY, setLastScrollY] = useState(0)

  // Handle scroll behavior - same as desktop navbar
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY

      // Show navbar if at top of page
      if (currentScrollY < 10) {
        setIsVisible(true)
      }
      // Hide when scrolling down, show when scrolling up
      else if (currentScrollY > lastScrollY && currentScrollY > 100) {
        setIsVisible(false)
      } else if (currentScrollY < lastScrollY) {
        setIsVisible(true)
      }

      setLastScrollY(currentScrollY)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [lastScrollY])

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
          <div className="ml-2 mr-auto min-w-0 max-w-[175px] flex-1 [&_p]:truncate">
            <PrivyConnectWallet type="mobile" citizenContract={citizenContract} />
          </div>
          <div className="flex items-center space-x-2 flex-shrink-0">
            <LanguageChange />
            <NavSearch />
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
                  href="/join"
                  className="inline-flex min-h-[44px] items-center rounded-full bg-moon-gold px-4 text-sm font-semibold text-[#1c1408]"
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
