import { useSession } from 'next-auth/react'
import { useEffect, useRef, useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'

type Status = 'idle' | 'loading' | 'success' | 'error'

export async function getOperatorAuthHeaders(
  getAccessToken: () => Promise<string | null>,
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const accessToken = await getAccessToken().catch(() => null)
  return {
    ...(extra ?? {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  }
}

// Client-side check that the user is an allow-listed operator (see
// `OPERATORS` in `const/config.ts`). Server-side gate is `isOperator`
// middleware on `/api/operator/check-eb`.
//
// Prefer a fresh Privy access token over the NextAuth cookie: NextAuth JWTs
// live 24h while Privy access tokens expire after 1h, so relying solely on the
// cookie causes stale-token 401s on long-lived sessions.
export function useIsExecutive() {
  const { data: session, status: sessionStatus } = useSession()
  const { ready: privyReady, authenticated: privyAuthenticated, user, getAccessToken } =
    usePrivyAccount()

  const [isExecutive, setIsExecutive] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const [lastError, setLastError] = useState<string | null>(null)
  const checkedKey = useRef<string | null>(null)
  const getAccessTokenRef = useRef(getAccessToken)
  getAccessTokenRef.current = getAccessToken

  const privyUserId = user?.id ?? null
  const sessionAccessToken = (session as any)?.accessToken ?? null

  useEffect(() => {
    let cancelled = false

    async function check() {
      // In local next-dev on testnet, surface the operator panel without a
      // Privy session so the Cycle Phase UI can be previewed. Server routes
      // still use the isOperator middleware (which also bypasses on testnet).
      // Never enable this for production/mainnet builds.
      if (
        process.env.NODE_ENV === 'development' &&
        process.env.NEXT_PUBLIC_CHAIN === 'testnet'
      ) {
        setIsExecutive(true)
        setStatus('success')
        setLastError(null)
        return
      }

      const hasPrivy = privyReady && privyAuthenticated && Boolean(privyUserId)
      const hasSession = sessionStatus === 'authenticated'

      if (!hasPrivy && (!privyReady || sessionStatus === 'loading')) return
      if (!hasPrivy && !hasSession) {
        setIsExecutive(false)
        setStatus('idle')
        setLastError(null)
        checkedKey.current = null
        return
      }

      const key = hasPrivy
        ? `privy:${privyUserId}`
        : `session:${sessionAccessToken?.slice(-12) || 'session'}`
      if (checkedKey.current === key) return

      setStatus('loading')
      setLastError(null)
      try {
        const accessToken = hasPrivy
          ? await getAccessTokenRef.current().catch(() => null)
          : null
        if (cancelled) return
        if (hasPrivy && !accessToken && !hasSession) {
          setIsExecutive(false)
          setStatus('error')
          setLastError('Unable to obtain Privy access token')
          return
        }
        const res = await fetch('/api/operator/check-eb', {
          credentials: 'include',
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        })
        if (cancelled) return
        if (res.ok) {
          checkedKey.current = key
          setIsExecutive(true)
          setStatus('success')
        } else {
          let body: any = null
          try {
            body = await res.json()
          } catch {}
          setIsExecutive(false)
          // Only cache a denial when we verified the current auth source. A
          // missing Privy token falling back to a stale session cookie must be
          // treated as a transient error so it can be retried once a fresh
          // token is available.
          const definitiveDenial =
            (!hasPrivy || Boolean(accessToken)) && (res.status === 401 || res.status === 403)
          if (definitiveDenial) {
            checkedKey.current = key
          }
          setStatus(definitiveDenial ? 'success' : 'error')
          setLastError(body?.error || `check-eb returned ${res.status}`)
        }
      } catch (err: any) {
        if (cancelled) return
        setIsExecutive(false)
        setStatus('error')
        setLastError(err?.message || 'check-eb fetch failed')
      }
    }

    check()
    return () => {
      cancelled = true
    }
  }, [sessionStatus, sessionAccessToken, privyReady, privyAuthenticated, privyUserId])

  return { isExecutive, status, lastError, session }
}
