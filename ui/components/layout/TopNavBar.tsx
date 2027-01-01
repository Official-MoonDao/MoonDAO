import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { moveMenuFocus } from '@/lib/layout/menuKeys'
import { isGroupActive, type NavGroup } from '@/lib/navigation/nav-config'
import useHideOnScrollDown from '@/lib/utils/hooks/useHideOnScrollDown'
import { LogoSidebar } from '../assets'
import { PrivyConnectWallet } from '../privy/PrivyConnectWallet'
import Chevron from './Chevron'
import { NavLink } from './NavLink'
import NavSearch from './NavSearch'
import AccountMenu from './account/AccountMenu'
import styles from './SiteNav.module.css'

interface TopNavBarProps {
  navigation: NavGroup[]
  lightMode: boolean
  setLightMode: (mode: boolean) => void
  citizenContract: any
}

type OpenMenu = {
  name: string
  /** Opened by a click or a key, so it stays when the pointer leaves. */
  pinned: boolean
}

const TopNavBar = ({ navigation, citizenContract }: TopNavBarProps) => {
  const router = useRouter()
  const isVisible = useHideOnScrollDown()
  const [open, setOpen] = useState<OpenMenu | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout>>()
  const groups = useRef<HTMLUListElement>(null)

  const stay = () => clearTimeout(leaving.current)

  useEffect(() => () => clearTimeout(leaving.current), [])

  // Close any open menu once navigation actually happens, so the panel does not
  // hang over the page the user just asked for.
  useEffect(() => {
    const close = () => setOpen(null)
    router.events.on('routeChangeComplete', close)
    return () => router.events.off('routeChangeComplete', close)
  }, [router.events])

  useEffect(() => {
    if (!open) return
    const dismiss = (event: Event) => {
      if (!groups.current?.contains(event.target as Node)) setOpen(null)
    }
    // Also for a menu the mouse opened, when no key has reached the bar yet.
    const onEscape = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setOpen(null)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  return (
    <nav className={styles.bar} data-hidden={!isVisible} aria-label="Main">
      <div className={styles.row}>
        <NavLink href="/" aria-label="MoonDAO home" className={styles.logo}>
          <span className={styles.wordmark}>
            <LogoSidebar />
          </span>
        </NavLink>

        <ul className={styles.groups} ref={groups}>
          {navigation.map((group) => (
            <GroupMenu
              key={group.name}
              group={group}
              isOpen={open?.name === group.name}
              onHover={() => {
                stay()
                if (open?.name !== group.name) setOpen({ name: group.name, pinned: false })
              }}
              onLeave={() => {
                stay()
                if (!open?.pinned) leaving.current = setTimeout(() => setOpen(null), 300)
              }}
              onToggle={() => {
                stay()
                // Pointing at a group opens it, so the click that follows must not close it.
                const close = open?.name === group.name && open.pinned
                setOpen(close ? null : { name: group.name, pinned: true })
              }}
              onOpen={() => setOpen({ name: group.name, pinned: true })}
              onClose={() => {
                stay()
                setOpen(null)
              }}
            />
          ))}
        </ul>

        <div className={styles.end}>
          <NavSearch />
          <div className={styles.wallet}>
            <PrivyConnectWallet type="desktop" citizenContract={citizenContract} />
          </div>
          <AccountMenu />
        </div>
      </div>
    </nav>
  )
}

type GroupMenuProps = {
  group: NavGroup
  isOpen: boolean
  onHover: () => void
  onLeave: () => void
  onToggle: () => void
  onOpen: () => void
  onClose: () => void
}

/** One group: its name is a link, and the arrow beside it opens the rest. */
function GroupMenu({ group, isOpen, onHover, onLeave, onToggle, onOpen, onClose }: GroupMenuProps) {
  const router = useRouter()
  const { t } = useTranslation('common')
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  // Set when a key asked for the menu, which is drawn only after this render.
  const focusOnOpen = useRef<'ArrowDown' | 'ArrowUp' | null>(null)
  const isActive = isGroupActive(group, router.pathname)
  const menuId = `nav-${group.href.replace(/\W+/g, '')}`

  useEffect(() => {
    if (!isOpen || !focusOnOpen.current) return
    moveMenuFocus(menu.current, focusOnOpen.current)
    focusOnOpen.current = null
  }, [isOpen])

  // A finger has no hover: without this check one tap would open the menu and close it again.
  const withMouse = (run: () => void) => (event: PointerEvent) => {
    if (event.pointerType === 'mouse') run()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isOpen) {
      onClose()
      button.current?.focus()
      return
    }
    if (isOpen && moveMenuFocus(menu.current, event.key)) {
      event.preventDefault()
      return
    }
    if (!isOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      focusOnOpen.current = event.key
      onOpen()
    }
  }

  return (
    <li
      className={styles.group}
      onPointerEnter={withMouse(onHover)}
      onPointerLeave={withMouse(onLeave)}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          onClose()
      }}
    >
      <NavLink href={group.href} className={styles.groupLink} data-active={isActive}>
        {t(group.name)}
      </NavLink>
      <button
        ref={button}
        type="button"
        className={styles.chevron}
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={`${group.name} menu`}
      >
        <Chevron />
      </button>
      {isOpen && (
        <div id={menuId} ref={menu} className={styles.menu}>
          <ul>
            {group.children.map((child) => (
              <li key={child.href}>
                <NavLink
                  href={child.href}
                  className={styles.item}
                  aria-current={router.asPath === child.href ? 'page' : undefined}
                >
                  {child.name}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

export default TopNavBar
