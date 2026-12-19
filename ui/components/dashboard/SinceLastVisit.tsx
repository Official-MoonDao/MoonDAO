import { ArrowTrendingDownIcon, ArrowTrendingUpIcon, SparklesIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useEffect } from 'react'
import type { ComponentType, SVGProps } from 'react'
import type { RaceSnapshot } from '@/lib/dashboard/useRaceSnapshots'
import type { Visit, VisitSnapshot } from '@/lib/dashboard/useLastVisit'

type Line = {
  key: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  tone: string
  text: string
  href: string
}

function ago(ms: number): string {
  const mins = Math.max(1, Math.floor((Date.now() - ms) / 60_000))
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

/** One line for a rank that moved between visits; null when it did not. */
function rankLine(
  key: string,
  board: string,
  href: string,
  before: number | null | undefined,
  now: number | null | undefined
): Line | null {
  if (before === undefined || now === undefined || before === now) return null
  if (now === null) return null
  if (before === null) {
    return {
      key,
      icon: ArrowTrendingUpIcon,
      tone: 'text-emerald-300',
      text: `You’re on the ${board} board at #${now}`,
      href,
    }
  }
  const moved = Math.abs(before - now)
  const places = `${moved} place${moved === 1 ? '' : 's'}`
  return now < before
    ? {
        key,
        icon: ArrowTrendingUpIcon,
        tone: 'text-emerald-300',
        text: `You moved up ${places} on the ${board} board (#${before} to #${now})`,
        href,
      }
    : {
        key,
        icon: ArrowTrendingDownIcon,
        tone: 'text-amber-300',
        text: `You slipped ${places} on the ${board} board (#${before} to #${now})`,
        href,
      }
}

/**
 * What changed for this Citizen since they last opened the dashboard on this
 * device: new feed rows, their own rank on the two leaderboards, and any race
 * whose favorite flipped. Renders nothing on a first visit.
 *
 * Ranks and races are undefined while loading, so a slow request is never
 * mistaken for a change.
 */
export default function SinceLastVisit({
  previous,
  record,
  newFeedCount,
  builderRank,
  frankRank,
  races,
}: {
  previous: Visit | null | undefined
  record: (snapshot: VisitSnapshot) => void
  /** Feed rows newer than the last visit; null while the feed loads. */
  newFeedCount: number | null
  builderRank: number | null | undefined
  frankRank: number | null | undefined
  races: RaceSnapshot[] | null
}) {
  // Save what this visit shows, for the next one to compare against.
  useEffect(() => {
    if (builderRank !== undefined) record({ builderRank })
  }, [builderRank, record])
  useEffect(() => {
    if (frankRank !== undefined) record({ frankRank })
  }, [frankRank, record])
  useEffect(() => {
    if (!races) return
    const raceLeaders: Record<number, string> = {}
    for (const race of races) if (race.leader) raceLeaders[race.deprizeId] = race.leader.label
    record({ raceLeaders })
  }, [races, record])

  if (!previous) return null

  const before = previous.snapshot
  const lines: Line[] = []

  if (newFeedCount !== null && newFeedCount > 0) {
    lines.push({
      key: 'feed',
      icon: SparklesIcon,
      tone: 'text-sky-300',
      text: `${newFeedCount} new update${newFeedCount === 1 ? '' : 's'} in the feed`,
      href: '#activity',
    })
  }
  const builders = rankLine('builders', 'builders', '/contributions', before.builderRank, builderRank)
  if (builders) lines.push(builders)
  const frank = rankLine('frank', 'Fly with Frank', '/frank?tab=leaderboard', before.frankRank, frankRank)
  if (frank) lines.push(frank)
  for (const race of races ?? []) {
    const was = before.raceLeaders?.[race.deprizeId]
    if (race.leader && was && was !== race.leader.label) {
      lines.push({
        key: `race-${race.deprizeId}`,
        icon: SparklesIcon,
        tone: 'text-cyan-300',
        text: `${race.leader.label} took the lead from ${was} in ${race.title}`,
        href: race.href,
      })
    }
  }

  return (
    <section
      aria-label="Since your last visit"
      className="mt-2 mb-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
        Since your last visit, {ago(previous.at)}
      </p>
      {lines.length === 0 ? (
        <p className="text-white/60 text-sm mt-1">You’re all caught up. Nothing new on your boards.</p>
      ) : (
        <ul className="mt-1.5 flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-1.5">
          {lines.map((line) => {
            const Icon = line.icon
            const body = (
              <>
                <Icon className={`w-4 h-4 flex-shrink-0 ${line.tone}`} />
                <span>{line.text}</span>
              </>
            )
            const className =
              'inline-flex items-center gap-1.5 text-sm text-white/85 hover:text-white transition-colors'
            return (
              <li key={line.key}>
                {line.href.startsWith('#') ? (
                  <a href={line.href} className={className}>
                    {body}
                  </a>
                ) : (
                  <Link href={line.href} className={className}>
                    {body}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
