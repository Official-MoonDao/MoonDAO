import { XMarkIcon } from '@heroicons/react/24/outline'
import { getAccessToken } from '@privy-io/react-auth'
import { useEffect, useRef, useState } from 'react'
import { moonPayAssetCode } from '@/lib/moonpay/platform'
import type { OnrampAsset } from '@/lib/onramp/assets'
import { LoadingSpinner } from '../layout/LoadingSpinner'

type Phase = 'loading' | 'connect' | 'buy' | 'blocked'

interface MoonPayPlatformCheckoutProps {
  address: string
  chainId: number
  asset: OnrampAsset
  /** Crypto amount to buy, in `asset` units. */
  cryptoAmount: number
  /** MoonPay accepted the payment; funds are on their way. */
  onSubmitted: () => void
  onClose: () => void
  /** MoonPay can't serve this purchase (not configured, region, limits); use another provider. */
  onUnavailable: (message: string) => void
}

const UNAVAILABLE_MESSAGES: Record<string, string> = {
  unsupportedRegion: "MoonPay isn't available in your region.",
  duplicateAccount: 'You already have a MoonPay account. Sign in to it to continue.',
}

export function MoonPayPlatformCheckout({
  address,
  chainId,
  asset,
  cryptoAmount,
  onSubmitted,
  onClose,
  onUnavailable,
}: MoonPayPlatformCheckoutProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [message, setMessage] = useState<string | null>(null)

  const callbacksRef = useRef({ onSubmitted, onClose, onUnavailable })
  useEffect(() => {
    callbacksRef.current = { onSubmitted, onClose, onUnavailable }
  }, [onSubmitted, onClose, onUnavailable])

  useEffect(() => {
    let cancelled = false
    let frame: { dispose(): void } | null = null
    const container = containerRef.current
    const assetCode = moonPayAssetCode(chainId, asset)

    const block = (text: string) => {
      if (cancelled) return
      setMessage(text)
      setPhase('blocked')
    }

    async function startBuy(client: any) {
      if (cancelled || !container) return
      setPhase('loading')
      const quote = await client.getQuote({
        source: { asset: { code: 'USD' } },
        destination: {
          asset: { code: assetCode },
          amount: asset === 'USDC' ? cryptoAmount.toFixed(2) : cryptoAmount.toFixed(6),
        },
        wallet: { address },
        paymentMethod: { type: 'card' },
      })
      if (cancelled) return
      if (!quote.ok) return block(quote.error?.message || 'MoonPay could not price this purchase.')
      if (!quote.value.data.executable) {
        return block('MoonPay cannot complete this purchase. Try another payment option.')
      }

      setPhase('buy')
      const widget = await client.setupWidget({
        quote: quote.value.data.signature,
        container,
        presentation: 'bare',
        onEvent: (event: any) => {
          if (event.kind === 'complete') callbacksRef.current.onSubmitted()
          if (event.kind === 'close') callbacksRef.current.onClose()
          if (event.kind === 'error') block(event.payload?.message || 'MoonPay ran into a problem.')
        },
      })
      if (cancelled) return widget.ok && widget.value.dispose()
      if (!widget.ok) return block(widget.error.message)
      frame = widget.value
    }

    async function run() {
      if (!assetCode) {
        return callbacksRef.current.onUnavailable("MoonPay can't deliver to this network.")
      }

      const accessToken = await getAccessToken()
      const res = await fetch('/api/moonpay/session', {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      })
      if (cancelled) return
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body.sessionToken) {
        return callbacksRef.current.onUnavailable(body.error || 'MoonPay is unavailable right now.')
      }

      const { createClient } = await import('@moonpay/platform-sdk-web')
      const client = createClient({
        sessionToken: body.sessionToken,
        theme: { appearance: 'dark' },
      })

      const connection = await client.getConnection()
      if (cancelled) return
      if (!connection.ok) return block(connection.error.message)

      const status: string = connection.value.status
      if (status === 'active') return startBuy(client)
      if (status === 'unavailable') {
        const reason = (connection.value as any).reason
        return callbacksRef.current.onUnavailable(
          UNAVAILABLE_MESSAGES[reason] || "MoonPay can't serve your account right now."
        )
      }
      if (status === 'pending') {
        return block('MoonPay is still reviewing your details. Check your email and try again.')
      }
      if (status !== 'connectionRequired') {
        return callbacksRef.current.onUnavailable("MoonPay can't serve your account right now.")
      }

      if (!container) return
      setPhase('connect')
      const connect = await client.connect({
        container,
        presentation: 'bare',
        onEvent: (event: any) => {
          if (event.kind === 'close') callbacksRef.current.onClose()
          if (event.kind === 'error') block('MoonPay sign-in failed. Please try again.')
          if (event.kind !== 'complete') return
          frame?.dispose()
          frame = null
          if (event.payload?.status === 'active') {
            void startBuy(client)
          } else if (event.payload?.status === 'pending') {
            block('MoonPay is still reviewing your details. Check your email and try again.')
          } else {
            callbacksRef.current.onUnavailable("MoonPay couldn't verify your account.")
          }
        },
      })
      if (cancelled) return connect.ok && connect.value.dispose()
      if (!connect.ok) return block(connect.error.message)
      frame = connect.value
    }

    run().catch(() => block('MoonPay is unavailable right now. Please try again.'))

    return () => {
      cancelled = true
      frame?.dispose()
    }
  }, [address, chainId, asset, cryptoAmount])

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md max-h-[92vh] flex flex-col rounded-2xl border border-white/10 bg-gray-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-base font-semibold text-white">
            {phase === 'connect' ? 'Verify with MoonPay' : 'Pay with MoonPay'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-2 hover:bg-white/10 rounded-full transition-colors"
          >
            <XMarkIcon className="h-5 w-5 text-gray-300" />
          </button>
        </div>

        {phase === 'loading' && (
          <div className="flex items-center justify-center gap-2 py-16 text-gray-400 text-sm">
            <LoadingSpinner />
            Opening MoonPay…
          </div>
        )}
        {phase === 'blocked' && (
          <div className="p-6 flex flex-col gap-4 text-center">
            <p className="text-gray-300 text-sm">{message}</p>
            <button
              onClick={() => onUnavailable(message ?? '')}
              className="w-full px-4 py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-lg text-sm font-medium"
            >
              Try another payment option
            </button>
          </div>
        )}

        <div
          ref={containerRef}
          className={`flex-1 overflow-y-auto min-h-[560px] ${
            phase === 'connect' || phase === 'buy' ? '' : 'hidden'
          }`}
        />
      </div>
    </div>
  )
}
