import { useEffect, useRef, useState } from 'react'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import { OnrampDialog } from '../onramp/OnrampDialog'
import { CloseButton } from '../onramp/OnrampLayout'

interface MoonPayWidgetModalProps {
  /** Signed checkout link, usually requested before this opened. */
  url: Promise<string>
  onClose: () => void
  /** MoonPay can't serve this purchase (not configured, network, auth); use another provider. */
  onUnavailable: (message: string) => void
}

export function MoonPayWidgetModal({ url, onClose, onUnavailable }: MoonPayWidgetModalProps) {
  const [open, setOpen] = useState(true)
  const [src, setSrc] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const onUnavailableRef = useRef(onUnavailable)
  useEffect(() => {
    onUnavailableRef.current = onUnavailable
  }, [onUnavailable])

  useEffect(() => {
    let cancelled = false
    url.then(
      (value) => {
        if (!cancelled) setSrc(value)
      },
      (error: Error) => {
        if (!cancelled) onUnavailableRef.current(error?.message)
      }
    )
    return () => {
      cancelled = true
    }
  }, [url])

  return (
    <OnrampDialog
      open={open}
      label="Pay with MoonPay"
      onRequestClose={() => setOpen(false)}
      closeOnOutsideClick={false}
      onExited={onClose}
      className="flex h-[92vh] flex-col supports-[height:100dvh]:h-[92dvh] sm:!h-[min(720px,90vh)]"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-2">
        <h2 className="text-base font-semibold text-white">Pay with MoonPay</h2>
        <CloseButton onClick={() => setOpen(false)} testId="moonpay-widget-close" />
      </div>
      <div className="relative min-h-0 flex-1">
        {!loaded && (
          <div
            role="status"
            className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-neutral-400"
          >
            <LoadingSpinner width="w-4" height="h-4" />
            Opening payment…
          </div>
        )}
        {src && (
          <iframe
            src={src}
            title="MoonPay"
            allow="accelerometer; autoplay; camera; gyroscope; payment; clipboard-write"
            onLoad={() => setLoaded(true)}
            className="relative h-full w-full border-0"
          />
        )}
      </div>
    </OnrampDialog>
  )
}
