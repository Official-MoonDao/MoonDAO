import { RefObject, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SquareCropArea } from '@/lib/onboarding/cropGeometry'
import { useObjectUrl } from '@/lib/onboarding/useObjectUrl'
import ImageCropper from './ImageCropper'

const FOCUSABLE = 'button:not([disabled]), [tabindex="0"]'

const BUTTON =
  'min-h-[44px] rounded-full px-5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-cool'

interface PhotoAdjustSheetProps {
  photo: File
  initialCrop?: SquareCropArea
  /** Takes focus on close if the control that opened the sheet is gone. */
  fallbackFocusRef: RefObject<HTMLElement>
  onDone: (crop?: SquareCropArea) => void
  onRemove: () => void
  onClose: () => void
}

export default function PhotoAdjustSheet({
  photo,
  initialCrop,
  fallbackFocusRef,
  onDone,
  onRemove,
  onClose,
}: PhotoAdjustSheetProps) {
  const [crop, setCrop] = useState(initialCrop)
  const imageUrl = useObjectUrl(photo)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      const target = opener?.isConnected ? opener : fallbackFocusRef.current
      target?.focus()
    }
  }, [fallbackFocusRef])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // React events cross portals, so without this Enter and Esc would also
    // reach the form or modal that contains the photo.
    e.stopPropagation()
    e.nativeEvent.stopImmediatePropagation()
    if (e.key === 'Escape') return onClose()
    if (e.key !== 'Tab') return

    const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === dialogRef.current)) {
      e.preventDefault()
      last?.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first?.focus()
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-end justify-center overflow-y-auto overscroll-contain bg-black/70 sm:items-center"
      onMouseDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Adjust photo"
        tabIndex={-1}
        className="w-full rounded-t-2xl border border-white/10 bg-dark-cool p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white shadow-xl outline-none sm:w-auto sm:min-w-[420px] sm:rounded-2xl"
      >
        <h2 className="text-lg font-semibold">Adjust photo</h2>
        <p className="mb-6 mt-1 text-sm text-white/60">Drag to move. Drag a corner to resize.</p>

        {imageUrl && <ImageCropper imageUrl={imageUrl} crop={crop} onChange={setCrop} />}

        <div className="mt-8 flex items-center gap-2">
          <button
            type="button"
            onClick={onRemove}
            className={`${BUTTON} -ml-3 mr-auto px-3 text-red-300 hover:bg-white/5`}
          >
            Remove photo
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`${BUTTON} text-white/80 hover:bg-white/10`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onDone(crop)}
            className={`${BUTTON} bg-white text-dark-cool hover:bg-white/90`}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
