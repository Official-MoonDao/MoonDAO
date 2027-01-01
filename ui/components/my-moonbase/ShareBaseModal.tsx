import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { trackMyMoonbase } from '@/lib/analytics/ga4'
import { gameFontsReady } from '@/lib/games/cardText'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { baseSharePath, baseShareText, baseShareUrl, racesLine } from '@/lib/my-moonbase/share'
import { canvasToBlob, composeBaseCard, shareBase } from '@/lib/my-moonbase/shareCard'
import type { BaseSyncStatus } from '@/lib/my-moonbase/useMoonbaseSync'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import SiteDialog from '@/components/layout/SiteDialog'

type Stage = 'preparing' | 'ready' | 'failed'

function nextFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) =>
      left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(count)
  })
}

/**
 * The share window: saves anything outstanding so the link shows what is on
 * screen, takes a picture of the plot for the post, and offers the link.
 */
export default function ShareBaseModal({
  name,
  predicted,
  total,
  score,
  status,
  touch,
  capture,
  saveNow,
  onSignIn,
  onClose,
}: {
  name: string
  /** Races the visitor has predicted, and how many there are. */
  predicted: number
  total: number
  /** The Base Score, once the base has one. */
  score?: number
  status: BaseSyncStatus
  touch: boolean
  /** The plot as it stands, or null when there is no picture to take. */
  capture: () => HTMLCanvasElement | null
  /** Saves the base and resolves to its share id. */
  saveNow: () => Promise<string | null>
  onSignIn: () => void
  onClose: () => void
}) {
  const [stage, setStage] = useState<Stage>('preparing')
  const [id, setId] = useState<string | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [attempt, setAttempt] = useState(0)
  const blobRef = useRef<Blob | null>(null)
  const inputs = useRef({ name, predicted, total, capture, saveNow })
  inputs.current = { name, predicted, total, capture, saveNow }

  // Nothing to link to until the base is saved to an account, and nothing to
  // prepare while the account's own copy is still being read or chosen.
  const waiting = status === 'checking'
  const blocked =
    status === 'local' || status === 'unavailable' || status === 'conflict' ? status : null

  useEffect(() => {
    if (blocked || waiting) return
    let cancelled = false
    setStage('preparing')
    void (async () => {
      // Two frames, so the selection outline cleared on the way in is gone from the picture.
      await nextFrames(2)
      if (cancelled) return
      const current = inputs.current
      const frame = current.capture()
      const savedId = await current.saveNow()
      if (cancelled) return
      if (!savedId) {
        setStage('failed')
        return
      }
      setId(savedId)
      if (frame) {
        await gameFontsReady()
        const card = composeBaseCard({
          frame,
          name: current.name,
          detail:
            racesLine(current.predicted, current.total) || 'Predict the winners. Build the base.',
        })
        const blob = await canvasToBlob(card)
        if (cancelled) return
        blobRef.current = blob
        if (blob) setImageUrl(URL.createObjectURL(blob))
      }
      setStage('ready')
    })()
    return () => {
      cancelled = true
    }
  }, [blocked, waiting, attempt])

  useEffect(
    () => () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    },
    [imageUrl]
  )

  const link = id ? `${window.location.origin}${baseSharePath(id)}` : ''

  const share = async () => {
    if (!id) return
    trackMyMoonbase('my_moonbase_share', { method: touch ? 'sheet' : 'x' })
    const result = await shareBase({
      blob: blobRef.current,
      text: baseShareText(name, predicted, total, score),
      url: baseShareUrl(window.location.origin, id, touch ? 'sheet' : 'x'),
      preferSheet: touch,
    })
    setNote(
      result === 'clipboard' ? 'The image is copied. Press Ctrl+V (⌘V) in the post to add it.' : ''
    )
  }

  const copyLink = async () => {
    if (!id) return
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(baseShareUrl(window.location.origin, id, 'copy'))
      trackMyMoonbase('my_moonbase_share', { method: 'copy' })
      toast.success('Link copied', { style: toastStyle })
    } catch {
      toast.error('Could not copy the link. Select it and copy it by hand.', { style: toastStyle })
    }
  }

  return (
    <SiteDialog id="share-base-modal" title="Share your base" onClose={onClose}>
      <div className={form.form} data-testid="share-base">
        {blocked === 'local' && (
          <>
            <p>
              Your base is saved in this browser only. Predict a race or sign in to save it to your
              account and get a link anyone can open.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose()
                onSignIn()
              }}
              className={home.button}
            >
              Sign in
            </button>
          </>
        )}
        {blocked === 'unavailable' && (
          <p>Bases can’t be saved to an account right now, so there is no link to share.</p>
        )}
        {blocked === 'conflict' && (
          <p>
            Your account already holds a different base. Close this, choose which one to keep, then
            share it.
          </p>
        )}

        {!blocked && (waiting || stage === 'preparing') && (
          <p role="status">Saving your base and taking its picture…</p>
        )}

        {!blocked && !waiting && stage === 'failed' && (
          <>
            <p role="alert">
              Your base didn’t save to your account, so there is no link yet. It’s still in this
              browser.
            </p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={home.button}>
              Try again
            </button>
          </>
        )}

        {!blocked && !waiting && stage === 'ready' && id && (
          <>
            {imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={`A picture of the base ${name}`}
                className="w-full rounded-xl"
              />
            )}
            <div>
              <label htmlFor="share-base-link" className={form.label}>
                Link to your base
              </label>
              <input
                id="share-base-link"
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
                className={form.field}
              />
              <p className={form.hint}>
                Anyone with it can look around your base and see what you predicted.{' '}
                <a
                  href={baseSharePath(id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  See what they see
                </a>
              </p>
            </div>
            <button type="button" onClick={() => void share()} className={home.button}>
              {touch ? 'Share your base' : 'Post it on X'}
            </button>
            {note && <p role="status">{note}</p>}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void copyLink()}
                className={`${home.ghost} flex-1`}
              >
                Copy link
              </button>
              {imageUrl && (
                <a
                  href={imageUrl}
                  download="my-moonbase.png"
                  className={`${home.ghost} flex-1 text-center`}
                >
                  Save image
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </SiteDialog>
  )
}
