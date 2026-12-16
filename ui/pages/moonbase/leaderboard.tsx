import { ChevronLeftIcon, TrophyIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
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
import Head from '@/components/layout/Head'
import ScoreBoard from '@/components/my-moonbase/ScoreBoard'

const PARTS = [
  {
    label: 'Operations',
    points: OPERATIONS_POINTS,
    text: 'How much of the base runs: hardware on a powered road, in comms range, clear of the landing blast.',
  },
  {
    label: 'Predictions',
    points: PREDICTIONS_POINTS,
    text: 'How many of the races to the Moon the builder has predicted.',
  },
  {
    label: 'Conviction',
    points: CONVICTION_POINTS,
    text: 'How long each pick has been held, and how few others share it.',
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
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/moonbase"
          className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
        >
          <ChevronLeftIcon className="h-3 w-3" />
          Moon Base Zero
        </Link>
        <div className="mt-2 flex items-center gap-2">
          <TrophyIcon className="h-7 w-7 text-amber-300" />
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">My Moonbase leaderboard</h1>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
          Every base here is built from predictions: pick the hardware you think wins each race to
          the Moon, then lay it out so the base runs. The better it runs and the longer the picks
          are held, the higher the Base Score. Open any base to look around it.
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="rounded-2xl border border-white/10 bg-black/40 p-4 sm:p-5">
            <ScoreBoard
              size="page"
              ownId={ownId}
              onLoad={(board, total) => trackMyMoonbase('my_moonbase_leaderboard_view', { board, total })}
              onVisit={(board) => trackMyMoonbase('my_moonbase_leaderboard_visit', { board })}
            />
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-cyan-300/30 bg-black/40 p-4">
              <h2 className="text-sm font-semibold text-white">
                {ownId ? 'Move your base up' : 'Put your base on the board'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-white/60">
                {ownId
                  ? 'Open your base to see where it ranks and what would lift it.'
                  : 'Predicting is free. Your first pick gives you hardware to place, and a guide walks you through the rest.'}
              </p>
              <Link
                href="/moonbase/mine"
                onClick={() => trackMyMoonbase('my_moonbase_leaderboard_cta', { has_base: !!ownId })}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-300 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-cyan-200"
              >
                <WrenchScrewdriverIcon className="h-4 w-4" />
                {ownId ? 'Open your base' : 'Build your base'}
              </Link>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <h2 className="text-sm font-semibold text-white">
                How a base scores{' '}
                <span className="font-normal text-white/40">out of {formatScore(SCORE_MAX)}</span>
              </h2>
              <ul className="mt-2 space-y-2.5">
                {PARTS.map((part) => (
                  <li key={part.label}>
                    <p className="flex items-baseline justify-between text-xs font-medium text-white">
                      {part.label}
                      <span className="tabular-nums text-white/50">{part.points}</span>
                    </p>
                    <p className="text-[11px] leading-snug text-white/50">{part.text}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] leading-snug text-white/40">
                A base appears here only once its builder joins.
                {WEEKLY_BOARD_SHOWN && ' The weekly board starts again every Monday, 00:00 UTC.'}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </>
  )
}
