import { useEffect, useRef, useState, type ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Modal from '@/components/layout/Modal'
import p from './Prize.module.css'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, iframe, [tabindex]:not([tabindex="-1"])'

/** True while this is the window the visitor is using. */
function isOnTop(box: HTMLElement | null): boolean {
  if (!box) return false
  // Privy's sign-in and wallet windows open on top and handle their own keys.
  if (document.querySelector('#privy-dialog')) return false
  // So does the card payment window, which is not one of ours.
  const funds = document.getElementById('deprize-add-funds')
  if (funds && !funds.querySelector('[data-prize-dialog]')) return false
  const open = document.querySelectorAll('[data-prize-dialog]')
  return open[open.length - 1] === box
}

/**
 * Pop-up for the prize pages: a sheet on a phone, a box on a larger screen.
 * The middle scrolls, so the title and the button stay in view. It sits
 * outside the page, so it brings the page's colors and type with it.
 */
export default function PrizeDialog({
  id,
  title,
  kicker,
  onClose,
  children,
  footer,
  showToaster,
}: {
  id: string
  title: string
  /** Short line above the title. */
  kicker?: string
  onClose: () => void
  children?: ReactNode
  footer?: ReactNode
  showToaster?: boolean
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  // Read while rendering: a field with autoFocus takes focus before effects run.
  const [opener] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)
  )

  useEffect(() => {
    const box = boxRef.current
    // Leave focus alone when a field inside already took it.
    if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true })

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return
      const top = boxRef.current
      if (!top || !isOnTop(top)) return
      if (event.key === 'Escape') {
        closeRef.current()
        return
      }
      // Keep Tab inside the window while it is open.
      const fields = Array.from(top.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0
      )
      if (!fields.length) return
      const first = fields[0]
      const last = fields[fields.length - 1]
      const at = document.activeElement
      if (event.shiftKey && (at === first || at === top || !top.contains(at))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (at === last || !top.contains(at))) {
        event.preventDefault()
        first.focus()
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
      className={p.overlay}
      showCloseButton={false}
      showToaster={showToaster}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        data-prize-dialog
        className={`${home.root} ${p.dialog}`}
      >
        <div className={p.dialogHead}>
          <div>
            {kicker && <p className={p.kicker}>{kicker}</p>}
            <h2 id={`${id}-title`} className={home.title} data-testid="modal-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className={p.close}
            onClick={onClose}
            aria-label="Close"
            data-testid="modal-close"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
            </svg>
          </button>
        </div>
        <div className={p.dialogBody}>{children}</div>
        {footer && <div className={p.dialogFoot}>{footer}</div>}
      </div>
    </Modal>
  )
}
