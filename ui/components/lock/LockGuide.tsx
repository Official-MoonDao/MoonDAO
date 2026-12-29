import { LOCK_FILM_VIMEO_ID, lockFilm } from 'const/lockPageContent'
import useTranslation from 'next-translate/useTranslation'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import FilmPlayer from '@/components/layout/FilmPlayer'
import styles from './Lock.module.css'

const POINTS = [
  'The longer you lock, the more vMOONEY you get. Four years is the most.',
  'Your voting power is the square root of your vMOONEY, so small holders still count.',
  'vMOONEY falls to zero as your unlock date gets closer. Extend the lock to raise it again.',
]

/** What locking does, beside the form. The film shows once it has a Vimeo ID. */
export default function LockGuide() {
  const { t } = useTranslation('common')

  return (
    <aside className={styles.guide} aria-label="How locking works">
      {LOCK_FILM_VIMEO_ID && (
        <FilmPlayer
          className="w-full"
          vimeoId={LOCK_FILM_VIMEO_ID}
          film={lockFilm}
          playLabel={t('lockFilmPlay')}
          eventPrefix="lock_film"
          endCard={{
            title: t('lockFilmEndTitle'),
            ctaLabel: t('lockFilmEndCta'),
            ctaHref: '#lock-card',
            replayLabel: t('filmReplay'),
          }}
        />
      )}
      <div>
        <h2 className={styles.heading}>How locking works</h2>
        <ul className={styles.points}>
          {POINTS.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
      <div className={styles.links}>
        <CitizenButton href="/get-mooney" variant="ghost">
          Get MOONEY
        </CitizenButton>
        <CitizenButton href="/projects" variant="link">
          Vote on projects
        </CitizenButton>
      </div>
    </aside>
  )
}
