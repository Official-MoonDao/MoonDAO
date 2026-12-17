import { XMarkIcon } from '@heroicons/react/24/outline'
import { getAccessToken } from '@privy-io/react-auth'
import { useEffect, useRef, useState } from 'react'
import type { OnrampAsset } from '@/lib/onramp/assets'
import { LoadingSpinner } from '../layout/LoadingSpinner'

interface MoonPayWidgetModalProps {
  address: string
  chainId: number
  asset: OnrampAsset
  /** Crypto amount to buy, in `asset` units. */
  cryptoAmount: number
  baseCurrencyCode?: string
  onClose: () => void
  /** MoonPay can't serve this purchase (not configured, network, auth); use another provider. */
  onUnavailable: (message: string) => void
}

export function MoonPayWidgetModal({
  address,
  chainId,
  asset,
  cryptoAmount,
  baseCurrencyCode,
  onClose,
  onUnavailable,
}: MoonPayWidgetModalProps) {
  const [url, setUrl] = useState<string | null>(null)
  const onUnavailableRef = useRef(onUnavailable)
  useEffect(() => {
    onUnavailableRef.current = onUnavailable
  }, [onUnavailable])

  useEffect(() => {
    let cancelled = false
    async function load() {
      const accessToken = await getAccessToken()
      const res = await fetch('/api/moonpay/widget-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          walletAddress: address,
          chainId,
          asset,
          amount: cryptoAmount,
          ...(baseCurrencyCode ? { baseCurrencyCode } : {}),
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (cancelled) return
      if (!res.ok || typeof body.url !== 'string') {
        return onUnavailableRef.current(body.error || 'MoonPay is unavailable right now.')
      }
      setUrl(body.url)
    }
    load().catch(() => {
      if (!cancelled) onUnavailableRef.current('MoonPay is unavailable right now.')
    })
    return () => {
      cancelled = true
    }
  }, [address, chainId, asset, cryptoAmount, baseCurrencyCode])

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md h-[min(720px,92vh)] flex flex-col rounded-2xl border border-white/10 bg-gray-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
          <h2 className="text-base font-semibold text-white">Pay with MoonPay</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-2 hover:bg-white/10 rounded-full transition-colors"
          >
            <XMarkIcon className="h-5 w-5 text-gray-300" />
          </button>
        </div>
        {url ? (
          <iframe
            src={url}
            title="MoonPay"
            allow="accelerometer; autoplay; camera; gyroscope; payment; clipboard-write"
            className="flex-1 w-full border-0"
          />
        ) : (
          <div className="flex-1 flex items-center justify-center gap-2 text-gray-400 text-sm">
            <LoadingSpinner />
            Opening MoonPay…
          </div>
        )}
      </div>
    </div>
  )
}
