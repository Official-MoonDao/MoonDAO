import { useEffect, useRef, type ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Modal from '@/components/layout/Modal'
import p from './Prize.module.css'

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

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const box = boxRef.current
    // Leave focus alone when a field inside already took it.
    if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true })

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const open = document.querySelectorAll('[data-prize-dialog]')
      if (open[open.length - 1] === boxRef.current) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus?.({ preventScroll: true })
    }
  }, [])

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
