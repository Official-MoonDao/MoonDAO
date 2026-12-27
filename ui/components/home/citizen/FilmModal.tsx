import { HOME_FILM_VIMEO_ID, homeFilm } from 'const/homePageContent'
import useTranslation from 'next-translate/useTranslation'
import { useCallback, useEffect, useRef, useState } from 'react'
import FilmPlayer from '@/components/layout/FilmPlayer'
import styles from './FilmModal.module.css'

type FilmModalProps = {
  open: boolean
  onClose: () => void
}

const EXIT_MS = 180

export default function FilmModal({ open, onClose }: FilmModalProps) {
  const { t } = useTranslation('common')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [mounted, setMounted] = useState(false)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      setMounted(true)
      if (!dialog.open) dialog.showModal()
      requestAnimationFrame(() => setShown(true))
    } else if (dialog.open) {
      setShown(false)
      const timer = window.setTimeout(() => {
        dialog.close()
        setMounted(false)
      }, EXIT_MS)
      return () => window.clearTimeout(timer)
    }
  }, [open])

  const handleCancel = useCallback(
    (event: React.SyntheticEvent) => {
      event.preventDefault()
      onClose()
    },
    [onClose]
  )

  if (!HOME_FILM_VIMEO_ID) return null

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      data-shown={shown}
      aria-label={homeFilm.name}
      onCancel={handleCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={styles.panel}>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close film">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M6 6l12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        {/* `open` mounts the player inside the click itself, which browsers require
            before they let it start with sound. */}
        {(open || mounted) && (
          <FilmPlayer
            startPlaying
            vimeoId={HOME_FILM_VIMEO_ID}
            film={homeFilm}
            playLabel={t('homeFilmPlay')}
            eventPrefix="home_film"
            endCard={{
              title: t('homeFilmEndTitle'),
              ctaLabel: t('homeFilmEndCta'),
              ctaHref: '/citizen',
              replayLabel: t('filmReplay'),
            }}
          />
        )}
      </div>
    </dialog>
  )
}
