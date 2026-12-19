import { ArrowRightIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import type { ReactNode } from 'react'
import useSWR from 'swr'
import { useRaceSnapshots } from '@/lib/dashboard/useRaceSnapshots'
import type { BoardResponse } from '@/lib/touchdown/leaderboard'
import { missionNumberFor } from '@/lib/touchdown/mission'
import ScoreBoard from '@/components/my-moonbase/ScoreBoard'

function Card({
  title,
  subtitle,
  href,
  cta,
  children,
}: {
  title: string
  subtitle: string
  href: string
  cta: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 min-w-0">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-white text-lg font-bold leading-tight">{title}</h3>
          <p className="text-white/50 text-xs mt-0.5 leading-snug">{subtitle}</p>
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border bg-white/5 hover:bg-white/10 text-white/80 border-white/10 whitespace-nowrap flex-shrink-0 transition-colors"
        >
          {cta}
          <ArrowRightIcon className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

function RowSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2 animate-pulse" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 rounded-xl bg-white/[0.04]" />
      ))}
    </div>
  )
}

// ── Races ────────────────────────────────────────────────────────────────────

function Races({ address }: { address?: string }) {
  const { races } = useRaceSnapshots(address)

  return (
    <Card
      title="Races to the Moon"
      subtitle="Predict who gets there first. Free, and it scores your moonbase."
      href="/deprize"
      cta="All races"
    >
      {!races ? (
        <RowSkeleton rows={3} />
      ) : (
        <ul className="space-y-2">
          {races.map((race) => {
            const percent = race.leader ? Math.round(race.leader.share * 100) : 0
            return (
              <li key={race.deprizeId}>
                <Link
                  href={race.href}
                  className="group block rounded-xl bg-black/20 hover:bg-black/40 border border-white/5 hover:border-white/15 p-3 transition-colors"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-white text-sm font-semibold truncate">{race.title}</span>
                    {race.myPick ? (
                      <span className="text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
                        Your call: {race.myPick}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-cyan-300 whitespace-nowrap group-hover:text-cyan-200">
                        Predict →
                      </span>
                    )}
                  </div>
                  {race.leader ? (
                    <>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
                        <span className="text-white/70 truncate">{race.leader.label} leads</span>
                        <span className="text-white font-semibold tabular-nums">{percent}%</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] text-white/40">
                        {race.participants} Citizen{race.participants === 1 ? '' : 's'} predicting
                      </p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-xs text-white/50 leading-snug">{race.question}</p>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ── My Moonbase ──────────────────────────────────────────────────────────────

function Moonbase({ shareId }: { shareId: string | null }) {
  return (
    <Card
      title="My Moonbase"
      subtitle="Build a base from the hardware you predicted. Scored out of 1,000."
      href="/moonbase/mine"
      cta={shareId ? 'Open my base' : 'Build a base'}
    >
      {shareId && (
        <Link
          href="/moonbase/mine"
          className="block mb-3 rounded-xl overflow-hidden border border-white/10 hover:border-cyan-400/40 transition-colors"
        >
          {/* The same top-down render the share link uses. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/og/moonbase?id=${shareId}`}
            alt="Your moonbase, seen from above"
            loading="lazy"
            className="w-full aspect-[1200/630] object-cover bg-black/40"
          />
        </Link>
      )}
      <ScoreBoard ownId={shareId ?? undefined} limit={shareId ? 3 : 6} size="compact" />
    </Card>
  )
}

// ── Daily games ──────────────────────────────────────────────────────────────

const GAMES = [
  {
    key: 'touchdown',
    name: 'Touchdown',
    blurb: 'Land on the Moon in a minute',
    href: '/touchdown',
    api: '/api/touchdown/leaderboard',
  },
  {
    key: 'catch',
    name: 'Starship Catch',
    blurb: 'Catch the booster with the tower arms',
    href: '/starship',
    api: '/api/catch/leaderboard',
  },
  {
    key: 'first-tracks',
    name: 'First Tracks',
    blurb: 'Drive a rover through signal delay',
    href: '/rover',
    api: '/api/first-tracks/leaderboard',
  },
] as const

type GameBoards = Record<string, BoardResponse | null>

async function loadBoards(): Promise<GameBoards> {
  const mission = missionNumberFor()
  const boards = await Promise.all(
    GAMES.map(async (game) => {
      try {
        const res = await fetch(`${game.api}?m=${mission}&mode=easy`)
        return res.ok ? ((await res.json()) as BoardResponse) : null
      } catch {
        return null
      }
    })
  )
  return Object.fromEntries(GAMES.map((game, i) => [game.key, boards[i]]))
}

function DailyGames() {
  const { data } = useSWR('dashboard-game-boards', loadBoards, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  })

  return (
    <Card
      title="Today’s missions"
      subtitle="Three quick games. A new map and a fresh board every day."
      href="/touchdown"
      cta="Play"
    >
      {!data ? (
        <RowSkeleton rows={3} />
      ) : (
        <ul className="space-y-2">
          {GAMES.map((game) => {
            const board = data[game.key]
            const leader = board?.top?.[0]
            let line: ReactNode
            if (leader) {
              line = (
                <>
                  <span className="text-white/80">{leader.name}</span> leads with{' '}
                  <span className="text-white font-semibold tabular-nums">
                    {leader.score.toLocaleString('en-US')}
                  </span>
                  {board && board.total > 1 ? ` · ${board.total} pilots` : ''}
                </>
              )
            } else if (board?.yesterday) {
              line = (
                <>
                  No scores yet today. Yesterday:{' '}
                  <span className="text-white/80">{board.yesterday.name}</span>,{' '}
                  <span className="tabular-nums">{board.yesterday.score.toLocaleString('en-US')}</span>
                </>
              )
            } else {
              line = 'No scores yet today. Be the first on the board.'
            }
            return (
              <li key={game.key}>
                <Link
                  href={game.href}
                  className="group flex items-center gap-3 rounded-xl bg-black/20 hover:bg-black/40 border border-white/5 hover:border-white/15 p-3 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-white text-sm font-semibold truncate">
                      {game.name}
                      <span className="text-white/40 font-normal text-xs"> · {game.blurb}</span>
                    </p>
                    <p className="text-xs text-white/50 mt-0.5 truncate">{line}</p>
                  </div>
                  <span className="text-[10px] font-semibold text-amber-300 group-hover:text-amber-200 whitespace-nowrap">
                    Play →
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/**
 * The parts of the site that change daily and that a Citizen plays rather
 * than reads: the open DePrize races, their own moonbase, and the daily games.
 */
export default function PredictAndPlay({
  address,
  moonbaseShareId,
}: {
  address?: string
  /** The base last saved from this browser, if any. */
  moonbaseShareId: string | null
}) {
  return (
    <section aria-labelledby="predict-play-heading" className="mt-8">
      <h2 id="predict-play-heading" className="text-white text-lg font-bold mb-3">
        Predict and play
      </h2>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        <Races address={address} />
        <Moonbase shareId={moonbaseShareId} />
        <DailyGames />
      </div>
    </section>
  )
}
