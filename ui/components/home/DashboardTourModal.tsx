import { DASHBOARD_TOUR_VIMEO_URL } from 'const/config'
import { useCallback, useEffect, useRef, useState } from 'react'
import CtaButton from '@/components/home/landing/CtaButton'
import { VIMEO_ORIGIN, postToVimeo } from '@/components/layout/FilmPlayer'
import film from '@/components/layout/FilmPlayer.module.css'
import SiteDialog from '@/components/layout/SiteDialog'

export type DashboardTourSource = 'mint' | 'header'

type DashboardTourModalProps = {
  source: DashboardTourSource
  /** The citizen has not told other members about themselves yet. */
  introducing: boolean
  onClose: () => void
}

const PROGRESS_STEPS = [25, 50, 75]

function sendEvent(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
  window.gtag('event', name, { event_category: 'dashboard_tour', ...params })
}

/**
 * The "Welcome, Citizen" dashboard tour in a modal. The iframe mounts with the
 * modal and unmounts on close, so nothing from Vimeo loads on a normal
 * dashboard visit and the audio stops the moment it closes. It autoplays with
 * sound; if the browser blocks that, Vimeo shows its own play button.
 */
export default function DashboardTourModal({
  source,
  introducing,
  onClose,
}: DashboardTourModalProps) {
  const [ended, setEnded] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const secondsRef = useRef(0)

  const close = useCallback(() => {
    sendEvent('dashboard_tour_close', {
      source,
      seconds: Math.round(secondsRef.current),
      completed: ended,
    })
    onClose()
  }, [source, ended, onClose])

  useEffect(() => {
    sendEvent('dashboard_tour_open', { source })
  }, [source])

  // Player messages: progress at 25/50/75% and completion, each once.
  useEffect(() => {
    const sent = new Set<number>()
    const onMessage = (e: MessageEvent) => {
      const iframe = iframeRef.current
      if (e.origin !== VIMEO_ORIGIN || !iframe || e.source !== iframe.contentWindow) return
      let msg: any = e.data
      if (typeof msg === 'string') {
        try {
          msg = JSON.parse(msg)
        } catch {
          return
        }
      }
      // The player replies with the legacy event names (playProgress, finish)
      // when messaged with JSON strings, so accept both forms.
      switch (msg?.event) {
        case 'ready':
          postToVimeo(iframe, 'addEventListener', 'timeupdate')
          postToVimeo(iframe, 'addEventListener', 'ended')
          break
        case 'timeupdate':
        case 'playProgress': {
          if (typeof msg.data?.seconds === 'number') secondsRef.current = msg.data.seconds
          const percent = (msg.data?.percent ?? 0) * 100
          for (const step of PROGRESS_STEPS) {
            if (percent >= step && !sent.has(step)) {
              sent.add(step)
              sendEvent('dashboard_tour_progress', { source, percent: step })
            }
          }
          break
        }
        case 'ended':
        case 'finish':
          sendEvent('dashboard_tour_complete', { source })
          setEnded(true)
          break
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [source])

  if (!DASHBOARD_TOUR_VIMEO_URL) return null

  const sep = DASHBOARD_TOUR_VIMEO_URL.includes('?') ? '&' : '?'
  const src = `${DASHBOARD_TOUR_VIMEO_URL}${sep}autoplay=1&title=0&byline=0&portrait=0&dnt=1`

  return (
    <SiteDialog id="dashboard-tour-modal" title="Your dashboard in 90 seconds" onClose={close} wide>
      <div className={film.frame}>
        {ended ? (
          // Matches the film's last beat: the two next steps.
          <div className={film.end}>
            <p className={film.endTitle}>You&apos;re all set. See you in Discord.</p>
            <div className={film.endActions}>
              <CtaButton href="/citizen/edit">
                {introducing ? 'Introduce yourself' : 'Edit your profile'}
              </CtaButton>
              <CtaButton href="https://moondao.com/discord" target="_blank" variant="secondary">
                Join Discord
              </CtaButton>
            </div>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            src={src}
            title="Welcome, Citizen: a tour of your dashboard"
            // The dialog keeps Tab inside itself, and only finds a player that has this.
            tabIndex={0}
            className={film.fill}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>
    </SiteDialog>
  )
}
