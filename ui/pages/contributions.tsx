import { DEFAULT_CHAIN_V5, DEFAULT_CHAIN_V5_SLUG } from 'const/config'
import { useOnchainContributionsEnabled } from 'const/flags'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React, { useEffect, useId, useState } from 'react'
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
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { ContributionStandings, RewardPool } from '../components/contribution/ContributionMatchups'
import ContributionSubmitModal, {
  ContributionRemoveModal,
} from '../components/contribution/ContributionSubmitModal'
import styles from '../components/contribution/Contributions.module.css'
import DirectoryEmpty from '../components/directory/DirectoryEmpty'
import DirectoryImage from '../components/directory/DirectoryImage'
import DirectoryShell from '../components/directory/DirectoryShell'
import home from '../components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '../components/layout/Head'
import { NoticeFooter } from '../components/layout/NoticeFooter'
import type { Contribution } from './api/contributions/feed'

function CitizenSubmitButton({ onOpenForm }: { onOpenForm?: () => void }) {
  const { authenticated, login } = usePrivyAccount()
  const account = useActiveAccount()
  // Waits for the lookup to settle instead of timing out, and checks linked
  // wallets, so a slow RPC never shows a Citizen the mint prompt.
  const citizen = usePrizeChainCitizen(DEFAULT_CHAIN_V5)

  // Not signed in → prompt login
  if (!authenticated) {
    return (
      <button type="button" onClick={login} className={home.button}>
        Sign in to submit
      </button>
    )
  }

  // Signed in but citizen check still in-flight
  if (!account || citizen.isLoading) {
    return (
      <button type="button" disabled className={home.ghost}>
        Checking…
      </button>
    )
  }

  if (citizen.lookupFailed) {
    return (
      <button type="button" onClick={citizen.retry} className={home.ghost}>
        Couldn&apos;t check your citizenship. Try again
      </button>
    )
  }

  // A Citizen on another linked wallet, or an expired one: the form explains
  // what to do, so let them open it.
  const formExplains = !!onOpenForm && (!!citizen.linkedCitizenAddress || citizen.expired)

  // Signed in but not a citizen
  if (!citizen.isCitizen && !formExplains) {
    return (
      <Link href="/join" className={home.button} data-cta-location="contributions">
        Become a Citizen to submit
      </Link>
    )
  }

  // Citizen — open the in-app form. Disabled only before mount, or on a chain
  // with no Contributions table.
  return (
    <button type="button" onClick={onOpenForm} disabled={!onOpenForm} className={home.button}>
      Submit your work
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

/** Where the work can be seen. Links are typed by people, so only web addresses count. */
function workLinks(c: Contribution): string[] {
  const typed = c.linkList && c.linkList.length > 1 ? c.linkList : c.links ? [c.links] : []
  return typed
    .map((url) => (/^https?:\/\//i.test(url) ? url : `https://${url}`))
    .filter((url) => {
      try {
        return !!new URL(url)
      } catch {
        return false
      }
    })
}

// Shown in place of the submit button while evaluations are owed.
function SubmissionLocked({ gate, evaluations }: { gate: SubmissionGate; evaluations: number }) {
  const done = Math.min(evaluations, gate.required)
  return (
    <div id="submit" className={styles.action}>
      <div>
        <h2>Evaluate {gate.remaining} more to submit again</h2>
        <p>
          Your first submission is free. After that, each new one takes{' '}
          {SUBMISSION_GATE.evaluationsPerSubmission} evaluations of other people&apos;s work.
          You&apos;ve done {done} of {gate.required}.
        </p>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Evaluations done"
          aria-valuemin={0}
          aria-valuemax={gate.required}
          aria-valuenow={done}
        >
          <div style={{ width: `${(done / gate.required) * 100}%` }} />
        </div>
      </div>
      <Link href={EVALUATE_PATH} className={home.button}>
        Evaluate now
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
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const panelId = useId()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [citizenImages, setCitizenImages] = useState<Record<string, string>>({})

  useEffect(() => {
    setLoading(true)
    setFailed(false)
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
        setFailed(true)
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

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

  if (loading && !justSubmitted.length) return <p role="status">Loading…</p>

  if (!contributions.length) {
    return failed ? (
      <DirectoryEmpty
        message="The submissions didn't load."
        action={{ label: 'Try again', onClick: () => setAttempt((n) => n + 1) }}
      />
    ) : (
      <DirectoryEmpty message="Nothing has been submitted yet." />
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
    <ul className={styles.feed}>
      {entries.map(([name, items], index) => {
        const open = !!expanded[name]
        const panel = `${panelId}-${index}`
        // A group is keyed by name; the first wallet in it with a Citizen picture wins.
        const picture = items
          .map((c) => c.walletAddress?.trim().toLowerCase())
          .map((key) => (key ? citizenImages[key] : undefined))
          .find(Boolean)
        return (
          <li key={name}>
            <button
              type="button"
              className={styles.person}
              aria-expanded={open}
              aria-controls={panel}
              onClick={() => setExpanded((prev) => ({ ...prev, [name]: !prev[name] }))}
            >
              <span className={styles.face}>
                <DirectoryImage key={picture} src={picture} name={name} sizes="3rem" />
              </span>
              <span>
                <strong>{name}</strong>
                <small>{submissionCountLabel(items)}</small>
              </span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="m6 9 6 6 6-6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <div id={panel}>
              {open &&
                items.map((c) => (
                  <div
                    key={`${c.walletAddress || 'anonymous'}:${c.timestamp}:${c.description}`}
                    className={styles.entry}
                  >
                    {c.title && <h3>{c.title}</h3>}
                    <small>
                      {[c.area && shortArea(c.area), entryDate(c)].filter(Boolean).join(' · ')}
                    </small>
                    <p>
                      {splitTextLinks(c.description).map((seg, i) =>
                        seg.href ? (
                          <a
                            key={i}
                            href={seg.href}
                            target="_blank"
                            rel="noreferrer noopener nofollow"
                          >
                            {seg.text}
                          </a>
                        ) : (
                          <React.Fragment key={i}>{seg.text}</React.Fragment>
                        )
                      )}
                    </p>
                    <div className={styles.entryLinks}>
                      {workLinks(c).map((url, i, all) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer noopener nofollow">
                          {all.length > 1 ? `See the work, link ${i + 1}` : 'See the work'} ↗
                        </a>
                      ))}
                      {isOwn(c) && (
                        <>
                          <button type="button" onClick={() => onEdit?.(c)}>
                            Edit
                          </button>
                          <button type="button" onClick={() => onRemove?.(c)}>
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const STEPS = [
  { title: 'Submit', body: 'Describe any independent space work, inside MoonDAO or out.' },
  {
    title: 'Compare',
    body: 'Citizens judge submissions two at a time. The Senate decides the final split.',
  },
  { title: 'Get paid', body: 'Money and voting power reach your wallet after the quarter ends.' },
]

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
        title="Contributions"
        description="Citizens submit any independent space work, compare each other's, and share a reward pool every quarter."
      />
      <DirectoryShell
        title="Contributions"
        intro="Get rewarded for your space work, even if it wasn't for MoonDAO."
        artwork="/assets/home-print/control-land.webp"
      >
        {!explainerHidden && (
          <ol className={styles.steps}>
            {STEPS.map(({ title, body }, i) => (
              <li key={title}>
                <h2>
                  {i + 1}. {title}
                </h2>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        )}
        <div className={styles.actions}>
          {!gate.allowed ? (
            <SubmissionLocked gate={gate} evaluations={evaluations ?? 0} />
          ) : (
            <div id="submit" className={styles.action}>
              <div>
                <h2>What space work have you done?</h2>
                <p>
                  {inApp ? 'Say what you did and link to it.' : 'The form takes about 5 minutes.'}{' '}
                  <Link
                    href="/docs/Reference/Nested-Docs/Community-Rewards"
                    className="underline underline-offset-4"
                  >
                    How rewards work
                  </Link>
                </p>
              </div>
              <CitizenSubmitButton onOpenForm={inApp ? startSubmission : undefined} />
            </div>
          )}
          <div className={styles.action}>
            <div>
              <h2>Which work was better?</h2>
              <p>Compare two contributions and pick the stronger one.</p>
            </div>
            <Link href={EVALUATE_PATH} className={home.ghost}>
              Start comparing
            </Link>
          </div>
        </div>
        {cycleId != null && (
          <div className="mb-10">
            <RewardPool cycleId={cycleId} />
          </div>
        )}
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
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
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
