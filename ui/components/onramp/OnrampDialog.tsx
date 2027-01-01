import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Onramp.module.css'

const EXIT_MS = 180
const DIALOG_SELECTOR = '[data-onramp-dialog]'
/** Privy opens its own dialog on top of ours and handles its own keys. */
const PRIVY_DIALOG_SELECTOR = '#privy-dialog'
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  'iframe',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

let scrollLocks = 0
let unlockScroll: (() => void) | null = null

function lockBodyScroll(): () => void {
  scrollLocks += 1
  if (scrollLocks === 1) {
    const { body, documentElement: html } = document
    const previous = {
      body: body.style.overflow,
      html: html.style.overflow,
      padding: body.style.paddingRight,
    }
    const scrollbarWidth = window.innerWidth - html.clientWidth
    body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`
    unlockScroll = () => {
      body.style.overflow = previous.body
      html.style.overflow = previous.html
      body.style.paddingRight = previous.padding
    }
  }
  return () => {
    scrollLocks -= 1
    if (scrollLocks > 0) return
    unlockScroll?.()
    unlockScroll = null
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function focusableIn(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0
  )
}

/**
 * Remembers the control the visitor used last while `active`. A button that
 * disables itself on click loses focus before the dialog mounts, and Safari
 * never focuses clicked buttons, so `document.activeElement` is not enough.
 */
export function useLastUsedControl(active: boolean) {
  const ref = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!active) return
    const remember = (event: Event) => {
      const target = event.target as Element | null
      ref.current = target?.closest?.<HTMLElement>('button, a[href], input, [tabindex]') ?? null
    }
    document.addEventListener('focusin', remember)
    document.addEventListener('pointerdown', remember, true)
    return () => {
      document.removeEventListener('focusin', remember)
      document.removeEventListener('pointerdown', remember, true)
    }
  }, [active])
  return ref
}

interface OnrampDialogProps {
  open: boolean
  label: string
  /** Esc or a click outside. The owner decides whether to close. */
  onRequestClose: () => void
  /** False where a stray click would lose what the visitor has typed. */
  closeOnOutsideClick?: boolean
  /** Called once the exit transition is over and the dialog can unmount. */
  onExited: () => void
  returnFocusRef?: React.RefObject<HTMLElement | null>
  id?: string
  className?: string
  children: ReactNode
}

/**
 * Bottom sheet on phones, centred dialog from `sm` up.
 *
 * Focus is contained with sentinels at both ends rather than by pulling focus
 * back whenever it leaves: Privy's dialog and the payment iframes sit outside
 * or inside this one and must be able to take focus.
 */
export function OnrampDialog({
  open,
  label,
  onRequestClose,
  closeOnOutsideClick = true,
  onExited,
  returnFocusRef,
  id,
  className = '',
  children,
}: OnrampDialogProps) {
  const [visible, setVisible] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const openings = useRef(0)
  const onExitedRef = useRef(onExited)
  const onRequestCloseRef = useRef(onRequestClose)
  useEffect(() => {
    onExitedRef.current = onExited
    onRequestCloseRef.current = onRequestClose
  }, [onExited, onRequestClose])

  useLayoutEffect(() => {
    if (open) {
      // Reading layout commits the hidden styles, so the change below animates.
      panelRef.current?.getBoundingClientRect()
      setVisible(true)
      return
    }
    setVisible(false)
    const timer = setTimeout(() => onExitedRef.current(), prefersReducedMotion() ? 0 : EXIT_MS)
    return () => clearTimeout(timer)
  }, [open])

  // Released when closing starts, not on unmount: the caller may open another
  // dialog straight away, and that one would save our locked styles as its own.
  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    const opener = returnFocusRef?.current ?? (document.activeElement as HTMLElement | null)
    const release = lockBodyScroll()
    const opening = ++openings.current
    panel?.focus({ preventScroll: true })
    return () => {
      release()
      setTimeout(() => {
        // Open again already, so the focus belongs here.
        if (openings.current !== opening) return
        const active = document.activeElement
        const focusIsFree = !active || active === document.body || panel?.contains(active)
        if (focusIsFree && opener?.isConnected) opener.focus({ preventScroll: true })
      }, 0)
    }
  }, [open, returnFocusRef])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const target = event.target as Node | null
      const isOurs = target === document.body || panelRef.current?.contains(target)
      if (!isOurs || document.querySelector(PRIVY_DIALOG_SELECTOR)) return
      const dialogs = document.querySelectorAll(DIALOG_SELECTOR)
      if (dialogs[dialogs.length - 1] !== rootRef.current) return
      event.preventDefault()
      event.stopPropagation()
      onRequestCloseRef.current()
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [open])

  const focusEdge = (edge: 'first' | 'last') => {
    const panel = panelRef.current
    if (!panel) return
    const items = focusableIn(panel)
    const target = edge === 'first' ? items[0] : items[items.length - 1]
    ;(target ?? panel).focus()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={rootRef}
      id={id}
      data-onramp-dialog
      // Tells a `SiteDialog` underneath that the keyboard is ours.
      data-site-dialog
      // React events bubble to the parent tree through the portal, and parent
      // modals close on mousedown.
      onMouseDown={(event) => event.stopPropagation()}
      className="fixed inset-0 z-[9999] flex items-end justify-center sm:items-center sm:p-6"
    >
      <div
        aria-hidden
        data-testid="onramp-dialog-backdrop"
        onClick={closeOnOutsideClick ? onRequestClose : undefined}
        className={`${
          styles.shade
        } absolute inset-0 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          visible ? '' : 'opacity-0'
        }`}
      />
      <div tabIndex={0} aria-hidden onFocus={() => focusEdge('last')} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`${home.root} ${
          styles.sheet
        } relative w-full overscroll-contain pb-[env(safe-area-inset-bottom)] outline-none transition-[transform,opacity] duration-200 motion-reduce:transition-none sm:pb-0 ${
          visible
            ? 'ease-out'
            : 'translate-y-full ease-in sm:translate-y-2 sm:scale-[0.98] sm:opacity-0'
        } ${className || 'max-h-[92vh] supports-[height:100dvh]:max-h-[92dvh]'}`}
      >
        {children}
      </div>
      <div tabIndex={0} aria-hidden onFocus={() => focusEdge('first')} />
    </div>,
    document.body
  )
}
