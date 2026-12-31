import { type ReactNode, useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './SiteDialog.module.css'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

type SiteDialogProps = {
  id: string
  title: string
  onClose: () => void
  children: ReactNode
}

/**
 * Pop-up in the homepage's type and color: a sheet on a phone, a box on a larger screen. It sits
 * outside the page, so it brings those with it. Not a native `<dialog>`, because that would cover
 * the wallet's own confirmation window and block it.
 */
export default function SiteDialog({ id, title, onClose, children }: SiteDialogProps) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  // Read while rendering, before anything inside can take focus.
  const [opener] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)
  )

  useEffect(() => {
    box.current?.focus({ preventScroll: true })

    const onKey = (event: KeyboardEvent) => {
      const dialog = box.current
      // The wallet's windows open on top and handle their own keys.
      if (!dialog || document.querySelector('#privy-dialog')) return
      if (event.key === 'Escape') return close.current()
      if (event.key !== 'Tab') return
      const fields = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0
      )
      const at = document.activeElement
      const outside = !dialog.contains(at)
      const [first] = fields
      const last = fields[fields.length - 1]
      if (event.shiftKey ? at === first || at === dialog || outside : at === last || outside) {
        event.preventDefault()
        ;(event.shiftKey ? last : first)?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.({ preventScroll: true })
    }
  }, [opener])

  return (
    <Modal
      id={id}
      setEnabled={(open) => !open && onClose()}
      className={styles.overlay}
      showCloseButton={false}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className={`${home.root} ${styles.dialog}`}
      >
        <div className={styles.head}>
          <h2 id={`${id}-title`} className={home.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
            </svg>
          </button>
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </Modal>
  )
}
