import useTranslation from 'next-translate/useTranslation'
import { useRouter } from 'next/router'
import { useId, useState } from 'react'
import { isGroupActive, type NavGroup } from '@/lib/navigation/nav-config'
import Chevron from '../Chevron'
import { NavLink } from '../NavLink'
import styles from '../SiteNav.module.css'

type NavigationLinkProps = {
  item: NavGroup
  onNavigate: () => void
}

/** One group in the phone menu: its name is a link, and the arrow beside it unfolds the rest. */
const NavigationLink = ({ item, onNavigate }: NavigationLinkProps) => {
  const router = useRouter()
  const { t } = useTranslation('common')
  const id = useId()
  const isActive = isGroupActive(item, router.pathname)
  const [open, setOpen] = useState(isActive)

  return (
    <li className={styles.entry}>
      <div className={styles.entryRow}>
        <NavLink
          href={item.href}
          onClick={onNavigate}
          className={styles.entryLink}
          data-active={isActive}
        >
          {t(item.name)}
        </NavLink>
        <button
          type="button"
          className={styles.fold}
          aria-label={`${item.name} menu`}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <Chevron size={18} />
        </button>
      </div>
      {open && (
        <ul id={id} className={styles.sub}>
          {item.children.map((child) => (
            <li key={child.href}>
              <NavLink
                href={child.href}
                onClick={onNavigate}
                className={styles.subLink}
                aria-current={router.asPath === child.href ? 'page' : undefined}
              >
                {child.name}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

export default NavigationLink
