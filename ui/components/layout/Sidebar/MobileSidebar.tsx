import { Dialog, Transition } from '@headlessui/react'
import { Fragment, useEffect } from 'react'
import { useSwipeDirection } from '../../../lib/utils/hooks/useSwipeDirection'
import type { NavGroup } from '@/lib/navigation/nav-config'
import { LogoSidebar } from '../../assets'
import { NavLink } from '../NavLink'
import MobileAccountSection from '../account/MobileAccountSection'
import ColorsAndSocials from './ColorsAndSocials'
import NavigationLink from './NavigationLink'
import styles from '../SiteNav.module.css'

type MobileSidebarProps = {
  navigation: NavGroup[]
  lightMode?: boolean
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  isFullscreen?: boolean
}

const MobileSidebar = ({ navigation, sidebarOpen, setSidebarOpen }: MobileSidebarProps) => {
  //close sidebar when swiping left
  const swipeDirection = useSwipeDirection()
  useEffect(() => {
    if (sidebarOpen && swipeDirection === 'left') {
      setSidebarOpen(false)
    }
  }, [swipeDirection, sidebarOpen, setSidebarOpen])

  // The bar that opens this is hidden from 1280px up, so the menu closes with it.
  useEffect(() => {
    if (!sidebarOpen) return
    const desktop = window.matchMedia('(min-width: 1280px)')
    const close = () => desktop.matches && setSidebarOpen(false)
    desktop.addEventListener('change', close)
    return () => desktop.removeEventListener('change', close)
  }, [sidebarOpen, setSidebarOpen])

  const close = () => setSidebarOpen(false)

  return (
    <Transition.Root show={sidebarOpen} as={Fragment}>
      <Dialog as="div" aria-label="Main menu" className={styles.drawerLayer} onClose={close}>
        <Transition.Child
          as={Fragment}
          enter="transition-opacity ease-out duration-200 motion-reduce:transition-none"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="transition-opacity ease-in duration-150 motion-reduce:transition-none"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className={styles.shade} />
        </Transition.Child>

        <div className={styles.drawerFrame}>
          <Transition.Child
            as={Fragment}
            enter="transition-transform ease-out duration-200 motion-reduce:transition-none"
            enterFrom="-translate-x-full"
            enterTo="translate-x-0"
            leave="transition-transform ease-in duration-150 motion-reduce:transition-none"
            leaveFrom="translate-x-0"
            leaveTo="-translate-x-full"
          >
            <Dialog.Panel className={styles.drawer}>
              <div className={styles.drawerHead}>
                <NavLink href="/" aria-label="MoonDAO home" onClick={close} className={styles.logo}>
                  <span className={styles.wordmark}>
                    <LogoSidebar />
                  </span>
                </NavLink>
                <button
                  type="button"
                  className={styles.icon}
                  onClick={close}
                  aria-label="Close menu"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
                    <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.2" />
                  </svg>
                </button>
              </div>
              <nav className={styles.drawerBody}>
                <MobileAccountSection onNavigate={close} />
                <ul>
                  {navigation.map((group) => (
                    <NavigationLink key={group.name} item={group} onNavigate={close} />
                  ))}
                </ul>
                <ColorsAndSocials />
              </nav>
            </Dialog.Panel>
          </Transition.Child>
        </div>
      </Dialog>
    </Transition.Root>
  )
}

export default MobileSidebar
