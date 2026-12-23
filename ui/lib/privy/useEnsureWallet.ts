import { useEffect, useRef, useState } from 'react'

const RETRY_DELAYS_MS = [1_000, 3_000, 8_000, 20_000]

/** Creates a wallet while `needed` is true, trying again a few times if it fails. */
export function useEnsureWallet({
  needed,
  userId,
  createWallet,
}: {
  needed: boolean
  userId?: string
  createWallet: () => Promise<unknown>
}) {
  const createRef = useRef(createWallet)
  createRef.current = createWallet
  const running = useRef(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setAttempt(0)
  }, [userId])

  useEffect(() => {
    if (!needed || running.current || attempt > RETRY_DELAYS_MS.length) return
    const timer = setTimeout(
      () => {
        running.current = true
        createRef
          .current()
          .catch((err) => console.error('Could not create a wallet:', err))
          .finally(() => {
            running.current = false
            // Runs this effect again. It stops once the account has a wallet.
            setAttempt((n) => n + 1)
          })
      },
      attempt === 0 ? 0 : RETRY_DELAYS_MS[attempt - 1]
    )
    return () => clearTimeout(timer)
  }, [needed, userId, attempt])
}
