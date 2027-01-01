import { useEffect, useState } from 'react'
import { trackMyMoonbase } from '@/lib/analytics/ga4'
import {
  CONVICTION_POINTS,
  OPERATIONS_POINTS,
  PREDICTIONS_POINTS,
  SCORE_MAX,
  formatScore,
} from '@/lib/my-moonbase/score'
import { WEEKLY_BOARD_SHOWN } from '@/lib/my-moonbase/standing'
import { readStoredShareId } from '@/lib/my-moonbase/useMoonbaseSync'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/my-moonbase/Leaderboard.module.css'
import ScoreBoard from '@/components/my-moonbase/ScoreBoard'

const PARTS = [
  {
    label: 'Operations',
    points: OPERATIONS_POINTS,
    text: 'How much of the base runs. Hardware needs a powered road and a signal, away from the landing blast.',
  },
  {
    label: 'Predictions',
    points: PREDICTIONS_POINTS,
    text: 'How many of the races to the Moon the builder has predicted.',
  },
  {
    label: 'Conviction',
    points: CONVICTION_POINTS,
    text: 'How long each pick has been held, and how few others made it.',
  },
]

/** The My Moonbase leaderboard on a page of its own, for people who have not built a base yet. */
export default function MoonbaseLeaderboardPage() {
  // This browser's own base, if it has one, so its row can be marked.
  const [ownId, setOwnId] = useState<string | undefined>()
  useEffect(() => {
    setOwnId(readStoredShareId() ?? undefined)
  }, [])

  return (
    <>
      <Head
        title="My Moonbase leaderboard"
        description="The top moonbases, each built from the hardware its builder predicts will win the races to the Moon. Look around them, then build your own."
      />
      <DirectoryShell
        title="My Moonbase leaderboard"
        intro="Predict who wins each race to the Moon, then build a base from your picks. These are the best so far. Open one to look around."
        artwork="/assets/home-base/moon-base-zero.webp"
        focus="70% 62%"
        details={
          <div className="mt-6">
            <CitizenButton
              href="/moonbase/mine"
              onClick={() => trackMyMoonbase('my_moonbase_leaderboard_cta', { has_base: !!ownId })}
            >
              {ownId ? 'Open your base' : 'Build your base'}
            </CitizenButton>
          </div>
        }
      >
        <div className={styles.layout}>
          <ScoreBoard
            size="page"
            ownId={ownId}
            onLoad={(board, total) =>
              trackMyMoonbase('my_moonbase_leaderboard_view', { board, total })
            }
            onVisit={(board) => trackMyMoonbase('my_moonbase_leaderboard_visit', { board })}
          />
          <section>
            <h2 className={home.title}>
              How a base scores{' '}
              <span className={styles.outOf}>out of {formatScore(SCORE_MAX)}</span>
            </h2>
            <ul className={styles.parts}>
              {PARTS.map((part) => (
                <li key={part.label}>
                  <p className={styles.part}>
                    {part.label}
                    <span>{part.points}</span>
                  </p>
                  <p>{part.text}</p>
                </li>
              ))}
            </ul>
            <p className={styles.note}>
              A base appears here once its builder joins the leaderboard.
              {WEEKLY_BOARD_SHOWN && ' The weekly board starts again every Monday, 00:00 UTC.'}
            </p>
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
