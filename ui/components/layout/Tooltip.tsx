import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './Tooltip.module.css'

export type TooltipProps = {
  text: string
  children: React.ReactNode
  disabled?: boolean
  buttonClassName?: string
  /** @deprecated One size fits all of them now. */
  compact?: boolean
  /** The children are the mark, instead of sitting inside a round one. */
  wrap?: boolean
}

const EDGE = 16
const GAP = 10

/** A mark beside a label. Hover, focus or tap shows the explanation. */
export default function Tooltip({
  text,
  children,
  disabled,
  buttonClassName = '',
  wrap = false,
}: TooltipProps) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const mark = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const id = useId()

  // Above the mark, or below it when there is no room, and always inside the screen.
  useLayoutEffect(() => {
    if (!open || !mark.current || !tip.current) return setAt(null)
    const from = mark.current.getBoundingClientRect()
    const box = tip.current.getBoundingClientRect()
    const above = from.top - box.height - GAP
    const middle = from.left + from.width / 2 - box.width / 2
    setAt({
      top: above >= EDGE ? above : from.bottom + GAP,
      left: Math.max(EDGE, Math.min(middle, window.innerWidth - box.width - EDGE)),
    })
  }, [open, text])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onDown = (event: PointerEvent) => {
      if (!mark.current?.contains(event.target as Node)) close()
    }
    // Closes this first, and leaves the pop-up it sits in open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={mark}
        type="button"
        disabled={disabled}
        aria-label={wrap ? undefined : 'More about this'}
        aria-describedby={open ? id : undefined}
        className={`${wrap ? '' : styles.mark} ${buttonClassName}`}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setOpen(true)}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setOpen(false)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          // Inside a label or a card, the tap is only for the mark.
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        }}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={tip}
            id={id}
            role="tooltip"
            className={styles.tip}
            style={at ?? { top: 0, left: 0, visibility: 'hidden' }}
          >
            {text}
          </div>,
          document.body
        )}
    </>
  )
}
