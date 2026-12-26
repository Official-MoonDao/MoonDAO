import { DEFAULT_CHAIN_V5, DEFAULT_CHAIN_V5_SLUG } from 'const/config'
import { useOnchainContributionsEnabled } from 'const/flags'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React, { useEffect, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import { usePrizeChainCitizen } from '@/lib/citizen/usePrizeChainCitizen'
import {
  EVALUATE_PATH,
  EVALUATE_THEN_SUBMIT_PATH,
  shouldEvaluateFirst,
} from '@/lib/contributions/evaluateFirst'
import { contributionsTable, splitTextLinks } from '@/lib/contributions/onchain'
import {
  SUBMISSION_GATE,
  countSince,
  gateStartMs,
  submissionGate,
  type SubmissionGate,
} from '@/lib/contributions/submissionGate'
import { useEvaluationProgress } from '@/lib/contributions/useEvaluationProgress'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { ContributionStandings, RewardPool } from '../components/contribution/ContributionMatchups'
import ContributionSubmitModal, {
  ContributionRemoveModal,
} from '../components/contribution/ContributionSubmitModal'
import Container from '../components/layout/Container'
import ContentLayout from '../components/layout/ContentLayout'
import WebsiteHead from '../components/layout/Head'
import { NoticeFooter } from '../components/layout/NoticeFooter'
import type { Contribution } from './api/contributions/feed'

function CitizenSubmitButton({ onOpenForm }: { onOpenForm?: () => void }) {
  const { authenticated, login } = usePrivyAccount()
  const account = useActiveAccount()
  // Waits for the lookup to settle instead of timing out, and checks linked
  // wallets, so a slow RPC never shows a Citizen the mint prompt.
  const citizen = usePrizeChainCitizen(DEFAULT_CHAIN_V5)

  const baseClass =
    'flex-shrink-0 inline-flex items-center gap-2 px-6 py-3 font-semibold text-sm rounded-xl transition-all duration-200 whitespace-nowrap'

  const arrowIcon = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-4 w-4"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  )

  // Not signed in → prompt login
  if (!authenticated) {
    return (
      <button
        type="button"
        onClick={login}
        className={`${baseClass} bg-blue-500 hover:bg-blue-400 text-white`}
      >
        Sign In to Submit
        {arrowIcon}
      </button>
    )
  }

  // Signed in but citizen check still in-flight
  if (!account || citizen.isLoading) {
    return (
      <button disabled className={`${baseClass} bg-blue-500/50 text-white/60 cursor-not-allowed`}>
        <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
        Checking…
      </button>
    )
  }

  if (citizen.lookupFailed) {
    return (
      <button
        type="button"
        onClick={citizen.retry}
        className={`${baseClass} bg-blue-500/70 hover:bg-blue-500 text-white`}
      >
        Couldn&apos;t confirm Citizenship. Retry
      </button>
    )
  }

  // A Citizen on another linked wallet, or an expired one: the form explains
  // what to do, so let them open it.
  const formExplains = !!onOpenForm && (!!citizen.linkedCitizenAddress || citizen.expired)

  // Signed in but not a citizen
  if (!citizen.isCitizen && !formExplains) {
    return (
      <Link
        href="/citizen"
        className={`${baseClass} bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white`}
      >
        Become a Citizen to Submit
        {arrowIcon}
      </Link>
    )
  }

  // Citizen — open the in-app form. Disabled only before mount, or on a chain
  // with no Contributions table.
  return (
    <button
      type="button"
      onClick={onOpenForm}
      disabled={!onOpenForm}
      className={`${baseClass} ${
        onOpenForm
          ? 'bg-blue-500 hover:bg-blue-400 text-white'
          : 'bg-blue-500/50 text-white/60 cursor-not-allowed'
      }`}
    >
      Submit a Contribution
      {arrowIcon}
    </button>
  )
}

function entryTime(c: Contribution): number {
  const t = new Date(c.timestamp).getTime()
  return Number.isNaN(t) ? 0 : t
}

/** "3 submissions this quarter", or the all-time count for someone quiet this quarter. */
function submissionCountLabel(items: Contribution[]): string {
  const now = new Date()
  const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1).getTime()
  const recent = items.filter((c) => entryTime(c) >= quarterStart).length
  const n = recent || items.length
  return `${n} ${n === 1 ? 'submission' : 'submissions'}${recent ? ' this quarter' : ''}`
}

/** Google Form areas read "Label (e.g., examples)", several joined by commas. Keep the labels. */
function shortArea(area: string): string {
  return area.replace(/\s*\(e\.g\.[^)]*\)/g, '')
}

function entryDate(c: Contribution): string {
  const t = entryTime(c)
  return t
    ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : ''
}

// Shown in place of the submit button while evaluations are owed.
function SubmissionLocked({ gate, evaluations }: { gate: SubmissionGate; evaluations: number }) {
  const done = Math.min(evaluations, gate.required)
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 bg-white/5 border border-amber-400/25 rounded-2xl px-6 py-5">
      <div className="flex-1 min-w-0 w-full">
        <p className="text-white font-semibold text-sm mb-1">
          Evaluate {gate.remaining} more to submit again
        </p>
        <p className="text-gray-400 text-xs">
          Your first submission is free. After that, each new one takes{' '}
          {SUBMISSION_GATE.evaluationsPerSubmission} evaluations of other people&apos;s work.
        </p>
        <div
          className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={gate.required}
          aria-valuenow={done}
        >
          <div
            className="h-full rounded-full bg-amber-300/80"
            style={{ width: `${(done / gate.required) * 100}%` }}
          />
        </div>
        <p className="text-gray-500 text-xs mt-1 tabular-nums">
          {done} / {gate.required} evaluations
        </p>
      </div>
      <Link
        href={EVALUATE_PATH}
        className="flex-shrink-0 inline-flex items-center gap-2 px-6 py-3 font-semibold text-sm rounded-xl whitespace-nowrap bg-blue-500 hover:bg-blue-400 text-white"
      >
        Evaluate now →
      </Link>
    </div>
  )
}

type ContributionFeedProps = {
  /** Called once with the feed as the server returned it. */
  onLoaded?: (contributions: Contribution[]) => void
  justSubmitted?: Contribution[]
  /** Local edits by id, or null for a removed entry, until the cached feed catches up. */
  changed?: Record<number, Contribution | null>
  /** Wallet that may edit its own onchain entries. Unset hides the controls. */
  editor?: string
  onEdit?: (c: Contribution) => void
  onRemove?: (c: Contribution) => void
}

function ContributionFeed({
  onLoaded,
  justSubmitted = [],
  changed = {},
  editor,
  onEdit,
  onRemove,
}: ContributionFeedProps) {
  const [fetched, setFetched] = useState<Contribution[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [citizenImages, setCitizenImages] = useState<Record<string, string>>({})

  useEffect(() => {
    fetch('/api/contributions/feed')
      .then((r) => {
        if (!r.ok) throw new Error(`Feed request failed: ${r.status}`)
        return r.json()
      })
      .then((data) => {
        const contribs: Contribution[] = data.contributions || []
        setFetched(contribs)
        onLoaded?.(contribs)

        // Fetch citizen profile images for all unique, valid wallet addresses.
        // Addresses come from an untrusted public sheet, so validate the format
        // before sending them to the (SQL-backed) lookup endpoint.
        const addresses = [
          ...new Set(
            contribs
              .map((c) => c.walletAddress?.trim().toLowerCase())
              .filter((a): a is string => !!a && /^0x[a-f0-9]{40}$/.test(a))
          ),
        ]
        if (addresses.length > 0) {
          const params = new URLSearchParams({ addresses: addresses.join(',') })
          fetch(`/api/citizens/images-by-address?${params.toString()}`)
            .then((r) => (r.ok ? r.json() : {}))
            .then((map) => setCitizenImages(map))
            .catch((err) => console.warn('[ContributionFeed] citizen image fetch failed', err))
        }
      })
      .catch((err) => {
        console.error('[ContributionFeed]', err)
        setFetched([])
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The feed is cached for a few minutes. Show the caller's own new entries
  // until the cached response includes them.
  const fetchedIds = new Set(fetched.map((c) => c.id).filter((id) => id != null))
  const contributions = [
    ...justSubmitted.filter((c) => c.id == null || !fetchedIds.has(c.id)),
    ...fetched,
  ].flatMap((c) => {
    if (c.id == null || !(c.id in changed)) return [c]
    const next = changed[c.id]
    return next ? [next] : []
  })
  const isOwn = (c: Contribution) =>
    !!editor && c.id != null && c.walletAddress?.toLowerCase() === editor.toLowerCase()

  if (loading && !justSubmitted.length) {
    return (
      <div className="flex items-center justify-center py-12 text-white/40 text-sm">
        Loading contributions…
      </div>
    )
  }

  if (!contributions.length) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
        <p className="text-white/50 text-sm">
          No contributions have been submitted yet this quarter.
        </p>
        <p className="text-white/30 text-xs">Be the first — use the button above!</p>
      </div>
    )
  }

  const grouped = contributions.reduce<Record<string, Contribution[]>>((acc, c) => {
    const key = c.name || c.walletAddress || 'Anonymous'
    if (!acc[key]) acc[key] = []
    acc[key].push(c)
    return acc
  }, {})

  const entries = Object.entries(grouped)

  return (
    <div className="flex flex-col gap-3">
      {entries.map(([name, items]) => {
        const open = expanded[name]
        return (
          <div
            key={name}
            id={`contribution-${encodeURIComponent(name)}`}
            className="bg-white/5 border border-white/10 rounded-xl overflow-hidden transition-all"
          >
            <button
              type="button"
              aria-expanded={!!open}
              aria-controls={`contributions-panel-${name}`}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/5 transition-colors gap-4"
              onClick={() => setExpanded((prev) => ({ ...prev, [name]: !prev[name] }))}
            >
              <div className="flex items-center gap-3 min-w-0">
                {(() => {
                  // A group is keyed by name; pick the first wallet in the group
                  // that actually resolves to a citizen image.
                  const ipfs = items
                    .map((c) => c.walletAddress?.trim().toLowerCase())
                    .map((key) => (key ? citizenImages[key] : undefined))
                    .find(Boolean)
                  const imgSrc = ipfs ? getIPFSGateway(ipfs) : undefined
                  return imgSrc ? (
                    <Image
                      src={imgSrc}
                      alt={name}
                      width={36}
                      height={36}
                      className="w-9 h-9 rounded-xl object-cover flex-shrink-0"
                      unoptimized
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      {name[0]?.toUpperCase() || '?'}
                    </div>
                  )
                })()}
                <div className="min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{name}</p>
                  <p className="text-white/50 text-xs truncate">{submissionCountLabel(items)}</p>
                </div>
              </div>
              <svg
                className={`w-4 h-4 text-white/40 flex-shrink-0 transition-transform duration-200 ${
                  open ? 'rotate-180' : ''
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </button>

            {open && (
              <div
                id={`contributions-panel-${name}`}
                className="px-5 border-t border-white/10 divide-y divide-white/10"
              >
                {items.map((c) => (
                  <div
                    key={`${c.walletAddress || 'anonymous'}:${c.timestamp}:${c.description}`}
                    className="py-4"
                  >
                    {c.title && <p className="text-white font-semibold text-sm">{c.title}</p>}
                    <p className="text-xs mt-0.5 mb-2">
                      {c.area && <span className="text-blue-400">{shortArea(c.area)}</span>}
                      {c.area && entryDate(c) && <span className="text-white/30"> · </span>}
                      <span className="text-white/40">{entryDate(c)}</span>
                    </p>
                    <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-line break-words">
                      {splitTextLinks(c.description).map((seg, i) =>
                        seg.href ? (
                          <a
                            key={i}
                            href={seg.href}
                            target="_blank"
                            rel="noreferrer noopener nofollow"
                            className="text-blue-400 hover:text-blue-300 underline"
                          >
                            {seg.text}
                          </a>
                        ) : (
                          <React.Fragment key={i}>{seg.text}</React.Fragment>
                        )
                      )}
                    </p>
                    {c.linkList && c.linkList.length > 1 ? (
                      <div className="flex flex-wrap gap-x-4 mt-3">
                        {c.linkList.map((url, i) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs underline"
                          >
                            Supporting work {i + 1} ↗
                          </a>
                        ))}
                      </div>
                    ) : (
                      c.links && (
                        <a
                          href={c.links.startsWith('http') ? c.links : `https://${c.links}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs underline mt-3"
                        >
                          View supporting work ↗
                        </a>
                      )
                    )}
                    {isOwn(c) && (
                      <div className="flex gap-4 mt-3 text-xs">
                        <button
                          type="button"
                          onClick={() => onEdit?.(c)}
                          className="text-white/50 hover:text-white underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemove?.(c)}
                          className="text-white/50 hover:text-red-400 underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function ContributionsPage() {
  const flagOn = useOnchainContributionsEnabled()
  const inApp = flagOn && !!contributionsTable(DEFAULT_CHAIN_V5_SLUG)
  const [formOpen, setFormOpen] = useState(false)
  const [justSubmitted, setJustSubmitted] = useState<Contribution[]>([])
  const [changed, setChanged] = useState<Record<number, Contribution | null>>({})
  const [editing, setEditing] = useState<Contribution | null>(null)
  const [removing, setRemoving] = useState<Contribution | null>(null)
  const account = useActiveAccount()
  const router = useRouter()
  const [feed, setFeed] = useState<Contribution[] | null>(null)
  const [cycleId, setCycleId] = useState<number | null>(null)
  const { authenticated } = usePrivyAccount()
  const progress = useEvaluationProgress(
    authenticated && account?.address ? account.address.toLowerCase() : null
  )
  const evaluations = progress?.gateEvaluations ?? null

  // Evaluate-to-submit. Only submissions made since the rule went live count.
  // Counts stay null until both the feed and the voter's evaluation total have
  // loaded, and null never locks the form.
  // `?gate=on` previews the rule on a local build, as if it had always been live.
  const gateConfig =
    process.env.NODE_ENV === 'development' && router.query.gate === 'on'
      ? { ...SUBMISSION_GATE, startsAt: '1970-01-01T00:00:00Z' }
      : SUBMISSION_GATE
  const gateStart = gateStartMs(gateConfig)
  const wallet = account?.address?.toLowerCase()
  const feedIds = new Set((feed || []).map((c) => c.id).filter((id) => id != null))
  const ownEntries =
    feed && wallet
      ? [...justSubmitted.filter((c) => c.id == null || !feedIds.has(c.id)), ...feed].filter(
          (c) =>
            c.walletAddress?.toLowerCase() === wallet && !(c.id != null && changed[c.id] === null)
        )
      : null
  const ownSubmissions =
    ownEntries && gateStart != null ? countSince(ownEntries.map(entryTime), gateStart) : null

  // Someone who has both submitted and evaluated knows how this works, so the
  // 1-2-3 explainer steps aside. Remembered per wallet, so it doesn't flash in
  // on later visits while the counts load.
  const knowsTheRopes = !!ownEntries?.length && (progress?.picksTotal ?? 0) > 0
  const [explainerHidden, setExplainerHidden] = useState(false)
  useEffect(() => {
    const key = wallet && `contributions:explainer-hidden:${wallet}`
    if (!key) return setExplainerHidden(false)
    try {
      if (knowsTheRopes) localStorage.setItem(key, '1')
      setExplainerHidden(knowsTheRopes || localStorage.getItem(key) === '1')
    } catch {
      setExplainerHidden(knowsTheRopes)
    }
  }, [wallet, knowsTheRopes])
  const gate = submissionGate({ submissions: ownSubmissions, evaluations }, gateConfig)
  // Submitting starts with a look at other people's work. The evaluate page
  // sends them back here with ?submit=1, which goes straight to the form.
  const startSubmission = () => {
    if (shouldEvaluateFirst(progress)) router.push(EVALUATE_THEN_SUBMIT_PATH)
    else setFormOpen(true)
  }
  const arrivedToSubmit = router.isReady && router.query.submit === '1'
  useEffect(() => {
    if (!arrivedToSubmit || !inApp) return
    if (gate.allowed) setFormOpen(true)
    router.replace('/contributions', undefined, { shallow: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivedToSubmit, inApp])

  // Matchups used to live here, and old links still point at the anchor.
  useEffect(() => {
    if (window.location.hash === '#evaluate') router.replace(EVALUATE_PATH)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <WebsiteHead
        title="Citizen Contributions"
        description="Submit any independent space work to earn financial rewards and voting power, and help evaluate what other Citizens submitted this quarter."
      />
      <section className="mt-5 flex w-full animate-fadeIn flex-col items-start justify-start">
        <Container>
          <ContentLayout
            header="Citizen Contributions"
            headerSize="max(20px, 3vw)"
            mainPadding
            mode="compact"
            popOverEffect={false}
            isProfile
            description={
              <p className="text-sm md:text-base text-white/60">
                Submit any independent space work you&apos;ve done. It doesn&apos;t have to be for
                MoonDAO. Then help evaluate what other Citizens submitted.{' '}
                <a
                  href="/docs/Reference/Nested-Docs/Community-Rewards"
                  className="text-blue-400 hover:text-blue-300 underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  How rewards work
                </a>
              </p>
            }
            preFooter={
              <NoticeFooter
                defaultImage="../assets/MoonDAO-Logo-White.svg"
                defaultTitle="Need Help?"
                defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
                defaultButtonText="Submit a Ticket"
                defaultButtonLink="https://moondao.com/discord"
                imageWidth={200}
                imageHeight={200}
              />
            }
          >
            <div className="flex flex-col gap-8 max-w-[1200px] md:mb-[5vw] 2xl:mb-[2vw]">
              {/* How it works */}
              {!explainerHidden && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    {
                      step: '01',
                      title: 'Submit',
                      body: 'Describe your work using the form. Any independent space work counts, inside MoonDAO or out.',
                    },
                    {
                      step: '02',
                      title: 'Evaluate',
                      body: 'Citizens compare submissions head to head through the quarter. The Senate reviews the results and decides the final split.',
                    },
                    {
                      step: '03',
                      title: 'Get Paid',
                      body: 'Financial rewards and voting power are sent to your wallet after each quarter closes.',
                    },
                  ].map(({ step, title, body }) => (
                    <div key={step} className="bg-white/5 border border-white/10 rounded-xl p-5">
                      <p className="text-blue-400 font-heading font-semibold text-xs mb-2">
                        {step}
                      </p>
                      <p className="text-white font-semibold text-sm mb-1">{title}</p>
                      <p className="text-gray-400 text-xs leading-relaxed">{body}</p>
                    </div>
                  ))}
                </div>
              )}

              {cycleId != null && (
                <div className={explainerHidden ? '' : '-mt-4'}>
                  <RewardPool cycleId={cycleId} />
                </div>
              )}

              {/* Submit CTA */}
              {!gate.allowed ? (
                <SubmissionLocked gate={gate} evaluations={evaluations ?? 0} />
              ) : (
                <div
                  id="submit"
                  className="flex flex-col sm:flex-row items-center gap-4 bg-gradient-to-r from-blue-900/40 to-purple-900/30 border border-blue-500/20 rounded-2xl px-6 py-5 scroll-mt-24"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-blue-400 font-heading font-semibold text-xs mb-1">SUBMIT</p>
                    <p className="text-white font-semibold text-sm mb-1">
                      What space work have you done?
                    </p>
                    <p className="text-gray-400 text-xs">
                      {inApp
                        ? 'Add a title, an area, what you did and links to the work. Rewards are distributed after each quarter.'
                        : 'The form takes about 5 minutes. Rewards are distributed after each quarter.'}
                    </p>
                  </div>
                  <CitizenSubmitButton onOpenForm={inApp ? startSubmission : undefined} />
                </div>
              )}

              <Link
                href={EVALUATE_PATH}
                className="group -mt-4 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-4 transition-colors hover:border-white/20"
              >
                <span className="text-sm text-white/70">
                  <span className="font-semibold text-white">Evaluate your peers.</span> Compare two
                  contributions and pick the stronger one.
                </span>
                <span className="flex-shrink-0 text-sm font-semibold text-blue-300 group-hover:text-blue-200">
                  Start →
                </span>
              </Link>

              {/* The standings, with every submission on its own tab */}
              <ContributionStandings
                onCycle={setCycleId}
                submissions={
                  <ContributionFeed
                    onLoaded={setFeed}
                    justSubmitted={justSubmitted}
                    changed={changed}
                    editor={inApp ? account?.address : undefined}
                    onEdit={setEditing}
                    onRemove={setRemoving}
                  />
                }
              />
            </div>
          </ContentLayout>
        </Container>
      </section>
      {formOpen && (
        <ContributionSubmitModal
          setEnabled={setFormOpen}
          onEvaluate={() => router.push(EVALUATE_PATH)}
          onSubmitted={(c) => setJustSubmitted((prev) => [c, ...prev])}
        />
      )}
      {editing && (
        <ContributionSubmitModal
          setEnabled={(open) => !open && setEditing(null)}
          editing={editing}
          onSubmitted={(c) => setChanged((prev) => ({ ...prev, [c.id!]: c }))}
        />
      )}
      {removing && (
        <ContributionRemoveModal
          setEnabled={(open) => !open && setRemoving(null)}
          contribution={removing}
          onRemoved={(id) => setChanged((prev) => ({ ...prev, [id]: null }))}
        />
      )}
    </>
  )
}
