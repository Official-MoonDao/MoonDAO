import { PROPOSALS_FILM_VIMEO_ID, proposalsFilm } from 'const/proposalsPageContent'
import useTranslation from 'next-translate/useTranslation'
import FilmPlayer from '@/components/layout/FilmPlayer'

type ProjectFilmProps = {
  /** Starts the names of the events it sends. */
  eventPrefix: string
  /** The next step, offered when the film ends. */
  next: { label: string; href: string }
}

/** "Idea to funded": how a project gets its money, in a minute and a half. */
export default function ProjectFilm({ eventPrefix, next }: ProjectFilmProps) {
  const { t } = useTranslation('common')

  return (
    <FilmPlayer
      className="w-full"
      vimeoId={PROPOSALS_FILM_VIMEO_ID}
      film={proposalsFilm}
      playLabel={t('proposalsFilmPlay')}
      eventPrefix={eventPrefix}
      endCard={{
        title: t('proposalsFilmEndTitle'),
        ctaLabel: next.label,
        ctaHref: next.href,
        replayLabel: t('filmReplay'),
      }}
    />
  )
}
