import { getAccessToken } from '@privy-io/react-auth'
import { useCallback, useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { trackCitizenPhotoAiResult, trackCitizenPhotoAiStarted } from '@/lib/analytics/ga4'
import { createSquarePhoto } from '@/lib/onboarding/squarePhoto'
import fetcher from '@/lib/swr/fetcher'

const PORTRAIT_API_ROUTE = '/api/image-gen/portrait'
/** Slightly more than the route's own 60 s limit. */
const REQUEST_TIMEOUT_MS = 65_000

export const PORTRAIT_FILE_NAME = 'astronaut-portrait.jpg'

export type PortraitStatus = 'idle' | 'generating' | 'ready' | 'error'

function friendlyError(httpStatus?: number): string {
  if (httpStatus === 401) return 'Sign in to make your portrait. Your photo is unchanged.'
  if (httpStatus === 429) {
    return 'You have made several portraits already. Try again later. Your photo is unchanged.'
  }
  return 'That did not work this time. Your photo is unchanged.'
}

/** The server decides who is signed in: it also accepts a session cookie. */
async function readAccessToken(): Promise<string | null> {
  try {
    return await getAccessToken()
  } catch {
    return null
  }
}

export function useAstronautPortrait({ enabled = true }: { enabled?: boolean } = {}) {
  const { data } = useSWR<{ available: boolean }>(enabled ? PORTRAIT_API_ROUTE : null, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  })

  const [status, setStatus] = useState<PortraitStatus>('idle')
  const [error, setError] = useState<string>()
  const [elapsedMs, setElapsedMs] = useState(0)
  const activeRequest = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    activeRequest.current?.abort()
    activeRequest.current = null
    setStatus('idle')
    setError(undefined)
  }, [])

  useEffect(
    () => () => {
      activeRequest.current?.abort()
      activeRequest.current = null
    },
    []
  )

  useEffect(() => {
    if (status !== 'generating') return
    const startedAt = Date.now()
    setElapsedMs(0)
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000)
    return () => clearInterval(timer)
  }, [status])

  const generate = useCallback(async (photo: File): Promise<File | null> => {
    activeRequest.current?.abort()
    const request = new AbortController()
    activeRequest.current = request
    const isStale = () => activeRequest.current !== request

    setStatus('generating')
    setError(undefined)
    trackCitizenPhotoAiStarted()

    let timedOut = false
    let httpStatus: number | undefined
    const timer = setTimeout(() => {
      timedOut = true
      request.abort()
    }, REQUEST_TIMEOUT_MS)

    try {
      const token = await readAccessToken()
      if (isStale()) return null

      const response = await fetch(PORTRAIT_API_ROUTE, {
        method: 'POST',
        headers: {
          'Content-Type': 'image/jpeg',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: photo,
        signal: request.signal,
      })
      httpStatus = response.status
      if (!response.ok) throw new Error(`Portrait request failed: ${response.status}`)

      const { file } = await createSquarePhoto(await response.blob(), { name: PORTRAIT_FILE_NAME })
      if (isStale()) return null

      setStatus('ready')
      trackCitizenPhotoAiResult({ status: 'success', used_original: false, photo_method: 'ai' })
      return file
    } catch {
      if (isStale()) return null
      setStatus('error')
      setError(friendlyError(httpStatus))
      trackCitizenPhotoAiResult({
        status: timedOut || httpStatus === 504 ? 'timeout' : 'fail',
        used_original: true,
        photo_method: 'original',
      })
      return null
    } finally {
      clearTimeout(timer)
    }
  }, [])

  return {
    available: enabled && data?.available === true,
    status,
    error,
    elapsedMs,
    generate,
    cancel,
  }
}
