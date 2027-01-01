import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useAmbientVideo } from '@/lib/utils/hooks/useAmbientVideo'
import CtaButton from '@/components/home/landing/CtaButton'
import styles from './FilmPlayer.module.css'

export const VIMEO_ORIGIN = 'https://player.vimeo.com'

export type Film = {
  /** Shown as the iframe title and in the play button's accessible name. */
  name: string
  /** e.g. '1:35' */
  durationLabel: string
  /** The silent teaser loop that plays as the film's live poster. */
  loopPoster: string
  loopWebm: string
  loopMp4: string
}

/** Shown over the player when the film ends: the next step in the funnel. */
export type FilmEndCard = {
  title: string
  ctaLabel: string
  ctaHref: string
  replayLabel: string
}

type FilmPlayerProps = {
  vimeoId: string
  film: Film
  playLabel: string
  /**
   * GA event prefix: sends `<prefix>_play`, `<prefix>_50`, `<prefix>_complete`,
   * and `<prefix>_cta_click` from the end card.
   */
  eventPrefix: string
  endCard?: FilmEndCard
  caption?: ReactNode
  className?: string
  /** The visitor already pressed play elsewhere: skip the teaser and start with sound. */
  startPlaying?: boolean
}

// Talks to the Vimeo iframe over its postMessage API rather than loading
// player.js: the SDK is not in the CSP script-src, and everything we need
// (ready, play, timeupdate, ended, and the play command) works without it.
export function postToVimeo(
  iframe: HTMLIFrameElement | null,
  method: string,
  value?: string | number
) {
  iframe?.contentWindow?.postMessage(
    JSON.stringify(value === undefined ? { method } : { method, value }),
    VIMEO_ORIGIN
  )
}

// Skip the background preload for visitors on Data Saver or a slow link.
function canPreload() {
  const conn = (navigator as any).connection
  if (!conn) return true
  return !conn.saveData && !/(^|-)2g$|^3g$/.test(conn.effectiveType ?? '')
}

/**
 * A 16:9 film frame. A silent teaser loop plays as the film's live poster.
 * The Vimeo player loads hidden underneath it once the page is idle, or as
 * soon as the visitor shows intent (hover, focus, touch), so a click starts
 * the film with sound without waiting on Vimeo. Renders nothing without a
 * `vimeoId`.
 */
export default function FilmPlayer({
  vimeoId,
  film,
  playLabel,
  eventPrefix,
  endCard,
  caption,
  className = '',
  startPlaying = false,
}: FilmPlayerProps) {
  // 'preload': mounted early, waits for a play command. 'click': mounted by
  // the click itself, so it autoplays from its URL like a plain embed.
  const [mounted, setMounted] = useState<null | 'preload' | 'click'>(startPlaying ? 'click' : null)
  const [playing, setPlaying] = useState(startPlaying)
  const [ended, setEnded] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const loopRef = useRef<HTMLVideoElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const readyRef = useRef(false)
  const pendingPlayRef = useRef(false)
  const endCardRef = useRef<HTMLDivElement>(null)

  useAmbientVideo(loopRef, frameRef, !playing)

  const preload = useCallback(() => {
    setMounted((m) => m ?? 'preload')
  }, [])

  const play = () => {
    setPlaying(true)
    if (!mounted) {
      setMounted('click')
    } else if (readyRef.current) {
      postToVimeo(iframeRef.current, 'play')
    } else {
      pendingPlayRef.current = true
    }
  }

  const sendEvent = useCallback(
    (step: string) => {
      if (typeof window.gtag !== 'function') return
      window.gtag('event', `${eventPrefix}_${step}`, {
        event_category: eventPrefix,
        video_title: film.name,
      })
    },
    [eventPrefix, film.name]
  )

  const replay = () => {
    setEnded(false)
    // setCurrentTime is the current API's name, seekTo the legacy one.
    postToVimeo(iframeRef.current, 'setCurrentTime', 0)
    postToVimeo(iframeRef.current, 'seekTo', 0)
    postToVimeo(iframeRef.current, 'play')
  }

  // Move focus to the end card's CTA so keyboard users land on it.
  useEffect(() => {
    if (ended) endCardRef.current?.querySelector('a')?.focus()
  }, [ended])

  // Preload once the page has loaded and gone idle.
  useEffect(() => {
    if (!vimeoId || !canPreload()) return
    let idleId: number | undefined
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(preload, { timeout: 4000 })
      } else {
        timeoutId = setTimeout(preload, 2000)
      }
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    return () => {
      window.removeEventListener('load', schedule)
      if (idleId !== undefined) window.cancelIdleCallback(idleId)
      if (timeoutId !== undefined) clearTimeout(timeoutId)
    }
  }, [vimeoId, preload])

  // Player messages: subscribe on ready, flush a queued play, and send the
  // play / 50% / complete analytics (each once per page view).
  useEffect(() => {
    if (!mounted) return
    readyRef.current = false
    const sent = new Set<string>()
    const track = (step: string) => {
      if (sent.has(step)) return
      sent.add(step)
      sendEvent(step)
    }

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
      // We message the player with JSON strings, and it replies with the
      // legacy event names (playProgress, finish), so accept both forms.
      switch (msg?.event) {
        case 'ready':
          readyRef.current = true
          postToVimeo(iframe, 'addEventListener', 'play')
          postToVimeo(iframe, 'addEventListener', 'timeupdate')
          postToVimeo(iframe, 'addEventListener', 'ended')
          if (pendingPlayRef.current) {
            pendingPlayRef.current = false
            postToVimeo(iframe, 'play')
          }
          break
        case 'play':
          setEnded(false)
          track('play')
          break
        case 'timeupdate':
        case 'playProgress':
          if (msg.data?.percent >= 0.5) track('50')
          break
        case 'ended':
        case 'finish':
          track('complete')
          setEnded(true)
          break
      }
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [mounted, sendEvent])

  if (!vimeoId) return null

  const embedSrc = `${VIMEO_ORIGIN}/video/${vimeoId}?autoplay=${
    mounted === 'click' ? 1 : 0
  }&muted=0&controls=1&loop=0&badge=0&autopause=0&byline=0&title=0&portrait=0&dnt=1`

  return (
    <figure className={className}>
      <div ref={frameRef} className={styles.frame}>
        {mounted && (
          <iframe
            ref={iframeRef}
            src={embedSrc}
            title={film.name}
            className={styles.fill}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            // Kept out of the tab order and the accessibility tree while it
            // waits hidden under the loop.
            tabIndex={playing ? undefined : -1}
            aria-hidden={playing ? undefined : true}
          />
        )}
        {ended && endCard && (
          // Covers Vimeo's own end screen ("more videos") with the next step.
          <div ref={endCardRef} className={styles.end}>
            <p className={styles.endTitle}>{endCard.title}</p>
            <div className={styles.endActions}>
              <div onClickCapture={() => sendEvent('cta_click')}>
                <CtaButton href={endCard.ctaHref} variant="primary">
                  {endCard.ctaLabel}
                </CtaButton>
              </div>
              <button type="button" onClick={replay} className={styles.replay}>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <path d="M3 4v5h5" />
                </svg>
                {endCard.replayLabel}
              </button>
            </div>
          </div>
        )}
        {!playing && (
          <button
            type="button"
            onClick={play}
            onPointerEnter={preload}
            onTouchStart={preload}
            onFocus={preload}
            aria-label={`${playLabel}: ${film.name} (${film.durationLabel})`}
            className={styles.play}
          >
            <video
              ref={loopRef}
              className={`ambient-video ${styles.fill}`}
              poster={film.loopPoster}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              tabIndex={-1}
            >
              <source src={film.loopWebm} type="video/webm" />
              <source src={film.loopMp4} type="video/mp4" />
            </video>
            <span className={styles.label}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M6 3.5v17a1 1 0 0 0 1.53.85l13.6-8.5a1 1 0 0 0 0-1.7L7.53 2.65A1 1 0 0 0 6 3.5Z" />
              </svg>
              <span className={styles.words}>{playLabel}</span>
              <span className={styles.time}>{film.durationLabel}</span>
            </span>
          </button>
        )}
      </div>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  )
}
