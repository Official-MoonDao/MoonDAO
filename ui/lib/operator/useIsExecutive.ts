import { useSession } from 'next-auth/react'
import { useEffect, useRef, useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'

type Status = 'idle' | 'loading' | 'success' | 'error'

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

      const hasPrivy = privyReady && privyAuthenticated && Boolean(user?.id)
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
        ? `privy:${user!.id}`
        : `session:${(session as any)?.accessToken?.slice(-12) || 'session'}`
      if (checkedKey.current === key) return
      checkedKey.current = key

      setStatus('loading')
      setLastError(null)
      try {
        const accessToken = hasPrivy ? await getAccessToken().catch(() => null) : null
        if (cancelled) return
        const res = await fetch('/api/operator/check-eb', {
          credentials: 'include',
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        })
        if (cancelled) return
        if (res.ok) {
          setIsExecutive(true)
          setStatus('success')
        } else {
          let body: any = null
          try {
            body = await res.json()
          } catch {}
          setIsExecutive(false)
          setStatus(res.status === 401 || res.status === 403 ? 'success' : 'error')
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
  }, [sessionStatus, session, privyReady, privyAuthenticated, user, getAccessToken])

  return { isExecutive, status, lastError, session }
}
