import { XMarkIcon } from '@heroicons/react/20/solid'
import { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { splitBackdropBlur } from '@/lib/layout/splitBackdropBlur'
import { ModalSize, modalSizes } from '@/lib/layout/variants'
import SiteToaster from './SiteToaster'

export interface ModalProps {
  id: string
  setEnabled: (enabled: boolean) => void
  children?: ReactNode
  className?: string
  size?: ModalSize
  title?: string
  showCloseButton?: boolean
  /** The layout already shows toasts above every pop-up, so a second one would repeat them. */
  showToaster?: boolean
  onClose?: () => void
}

function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.body)
}

/** The bare layer a pop-up sits on. For a pop-up with a title, use `SiteDialog`. */
export default function Modal({
  id,
  setEnabled,
  children,
  className,
  size = 'md',
  title,
  showCloseButton = true,
  showToaster = false,
  onClose,
}: ModalProps) {
  const handleClose = () => {
    if (onClose) {
      onClose()
    }
    setEnabled(false)
  }

  const sizeClass = modalSizes[size] || modalSizes.md
  const overlayClassName =
    className ||
    'fixed inset-0 z-[9999] flex items-start justify-center overflow-auto bg-[rgb(3_5_26_/_0.82)] animate-fadeIn'
  const { scrollClassName, blurClassName, blurZClassName } = splitBackdropBlur(overlayClassName)
  const contentClassName = className
    ? 'relative'
    : `${sizeClass} relative mx-auto rounded-2xl bg-[var(--panel)] text-[color:var(--ink)]`

  return (
    <Portal>
      {blurClassName && (
        <div
          aria-hidden
          className={`pointer-events-none fixed inset-0 ${blurZClassName} ${blurClassName}`}
        />
      )}
      <div
        onMouseDown={(e: any) => {
          e.stopPropagation()
          if (e.target.id === id) handleClose()
        }}
        id={id}
        className={scrollClassName}
      >
        {className ? (
          <div className={contentClassName}>
            {showCloseButton && !title && (
              <button
                onClick={handleClose}
                className="absolute top-4 right-4 z-10 p-3 text-white/70 transition-colors hover:text-white"
                aria-label="Close modal"
                data-testid="modal-close"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            )}
            <div>{children}</div>
          </div>
        ) : (
          <div className="mt-12 pb-12 w-full flex justify-center px-2 sm:px-4">
            <div className={contentClassName}>
              {showCloseButton && !title && (
                <button
                  onClick={handleClose}
                  className="absolute top-4 right-4 z-10 p-3 text-white/70 transition-colors hover:text-white"
                  aria-label="Close modal"
                  data-testid="modal-close"
                >
                  <XMarkIcon className="w-6 h-6" />
                </button>
              )}
              {title && (
                <div className="flex items-center justify-between p-6 relative">
                  <h2 className="font-heading text-xl font-bold" data-testid="modal-title">
                    {title}
                  </h2>
                  {showCloseButton && (
                    <button
                      onClick={handleClose}
                      className="-m-3 p-3 text-white/70 transition-colors hover:text-white"
                      aria-label="Close modal"
                      data-testid="modal-close"
                    >
                      <XMarkIcon className="w-6 h-6" />
                    </button>
                  )}
                </div>
              )}
              <div className={title || showCloseButton ? 'p-4 sm:p-6' : ''}>{children}</div>
            </div>
          </div>
        )}
      </div>
      {showToaster && <SiteToaster />}
    </Portal>
  )
}
