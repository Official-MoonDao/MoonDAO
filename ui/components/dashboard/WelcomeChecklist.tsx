import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import type { HistoryPage } from '@/lib/contributions/history'
import { useRaceSnapshots } from '@/lib/dashboard/useRaceSnapshots'
import type { QuestStatuses } from '@/lib/xp/useClaimableQuestsCount'
import type { MatchupStatus } from '@/components/home/DashboardMatchupPreview'

type Step = {
  key: string
  title: string
  why: string
  cta: string
  href: string
  /** Null while the answer is still loading. */
  done: boolean | null
}

async function fetchHistory(url: string): Promise<HistoryPage> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`history ${res.status}`)
  return res.json()
}

function collapsedKey(address: string): string {
  return `dashboard:checklist-collapsed:v1:${address.toLowerCase()}`
}

/**
 * The things every Citizen should do at least once, with a count of how many
 * are done. Each step is read from the same source that the action writes to,
 * so it checks itself off. Renders nothing while any step is still loading
 * (no flash for someone who finished long ago) and once every step is done.
 */
export default function WelcomeChecklist({
  address,
  missingProfileFields,
  profileEditHref,
  lockedMooney,
  questStatuses,
  matchup,
}: {
  address?: string
  missingProfileFields: string[]
  profileEditHref: string
  /** Total MOONEY locked; null while loading. */
  lockedMooney: number | null
  /** Null while quests are loading. */
  questStatuses: QuestStatuses | null
  /** Undefined while loading; null when matchups are unavailable. */
  matchup: MatchupStatus | null | undefined
}) {
  const { races } = useRaceSnapshots(address)
  // Same key as For You, so the two share one request.
  const { data: history, error: historyError } = useSWR(
    address ? `/api/contributions/history?wallet=${address}&limit=50` : null,
    fetchHistory,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  )
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    if (!address) return
    try {
      setCollapsed(window.localStorage.getItem(collapsedKey(address)) === '1')
    } catch {}
  }, [address])
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    if (!address) return
    try {
      window.localStorage.setItem(collapsedKey(address), next ? '1' : '0')
    } catch {}
  }

  if (!address) return null

  const questValues = questStatuses ? Object.values(questStatuses) : null
  const steps: Step[] = [
    {
      key: 'profile',
      title: 'Complete your profile',
      why: 'A bio and a location or link, so other Citizens can find you.',
      cta: 'Edit profile',
      href: profileEditHref,
      done: missingProfileFields.length === 0,
    },
    {
      key: 'lock',
      title: 'Lock MOONEY',
      why: 'Locked MOONEY is your vote and your share of the weekly fee pool.',
      cta: 'Lock MOONEY',
      href: '/lock',
      done: lockedMooney === null ? null : lockedMooney > 0,
    },
    {
      key: 'quest',
      title: 'Claim a quest',
      why: 'Quests pay XP for things you do across the network.',
      cta: 'See quests',
      href: '/quests',
      done: questValues ? questValues.includes('claimed') : null,
    },
    {
      key: 'predict',
      title: 'Make a prediction',
      why: 'Call who reaches the Moon first. It is free.',
      cta: 'Predict',
      href: races?.find((r) => !r.myPick)?.href ?? races?.[0]?.href ?? '/deprize',
      done: races ? races.some((r) => !!r.myPick) : null,
    },
    // Left out when matchups are unavailable, so the count stays reachable.
    ...(matchup === null
      ? []
      : [
          {
            key: 'evaluate',
            title: 'Judge a contribution',
            why: 'Pick the better of two. Your picks split the builder reward pool.',
            cta: 'Judge one',
            href: '#evaluate',
            done: matchup === undefined ? null : matchup.picksTotal > 0,
          },
        ]),
    {
      key: 'contribute',
      title: 'Submit a contribution',
      why: 'Log something you did for the mission to earn from the pool.',
      cta: 'Submit',
      href: '/contributions',
      done: history ? history.total > 0 || history.entries.length > 0 : historyError ? false : null,
    },
  ]

  if (steps.some((s) => s.done === null)) return null
  const doneCount = steps.filter((s) => s.done).length
  if (doneCount === steps.length) return null
  const next = steps.find((s) => !s.done)

  return (
    <section
      aria-labelledby="welcome-checklist-heading"
      className="mt-2 mb-5 rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-900/25 via-slate-900/40 to-slate-900/20 p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 id="welcome-checklist-heading" className="text-white text-lg font-bold">
            Get started
          </h2>
          <p className="text-white/55 text-xs mt-0.5">
            {doneCount} of {steps.length} done
            {collapsed && next ? ` · Next: ${next.title.toLowerCase()}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1 text-xs font-medium text-white/50 hover:text-white transition-colors flex-shrink-0"
        >
          {collapsed ? 'Show' : 'Hide'}
          {collapsed ? <ChevronDownIcon className="w-4 h-4" /> : <ChevronUpIcon className="w-4 h-4" />}
        </button>
      </div>

      <div
        className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-700"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      {!collapsed && (
        <ol className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {steps.map((step) => {
            const body = (
              <>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    step.done
                      ? 'bg-emerald-500 text-white'
                      : 'border border-white/25 text-transparent'
                  }`}
                >
                  <CheckIcon className="w-3.5 h-3.5" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm font-semibold leading-snug ${
                      step.done ? 'text-white/45 line-through' : 'text-white'
                    }`}
                  >
                    {step.title}
                  </span>
                  {!step.done && (
                    <>
                      <span className="block text-white/50 text-xs leading-snug mt-0.5">
                        {step.why}
                      </span>
                      <span className="inline-block text-emerald-300 group-hover:text-emerald-200 text-xs font-semibold mt-1.5">
                        {step.cta} →
                      </span>
                    </>
                  )}
                </span>
              </>
            )
            const className = `group flex gap-3 rounded-xl border p-3 h-full transition-colors ${
              step.done
                ? 'border-white/5 bg-white/[0.02]'
                : 'border-white/10 bg-white/[0.04] hover:border-emerald-400/40 hover:bg-white/[0.07]'
            }`
            return (
              <li key={step.key}>
                {step.done ? (
                  <div className={className}>{body}</div>
                ) : step.href.startsWith('#') ? (
                  <a href={step.href} className={className}>
                    {body}
                  </a>
                ) : (
                  <Link href={step.href} className={className}>
                    {body}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
