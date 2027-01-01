import { PROJECT_CYCLE } from 'const/config'
import type { ProjectCyclePhase } from 'const/config'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { useIsExecutive } from '@/lib/operator/useIsExecutive'
import { Project } from '@/lib/project/useProjectData'
import { getProposalCycle } from '@/lib/projectCycle/cycleQuarters'
import { formatSubmissionWindowClose, getSubmissionWindowClose } from '@/lib/utils/dates'
import tools from '@/components/admin/AdminTools.module.css'
import form from '@/components/layout/Form.module.css'
import AddToRetroactivesModal from './AddToRetroactivesModal'
import styles from './OperatorPanel.module.css'

type Props = {
  proposals: Project[]
  currentProjects: Project[]
  pastProjects: Project[]
  onAfterChange?: () => void
}

type ClearProgress = {
  total: number
  done: number
  failed: Array<{ projectId: number; error: string }>
}

type PhaseInfo = {
  configPhase: ProjectCyclePhase
  livePhase: ProjectCyclePhase
  nextPhase: ProjectCyclePhase | null
  quarter: number
  year: number
  overrideIsStale?: boolean
  override?: {
    phase: ProjectCyclePhase | null
    setBy?: string
    setAt?: string
    note?: string
  }
}

type SenateTallyRow = {
  mdp: number
  projectId: number | string
  name?: string
  status: string
  voteCount?: number
  approvalCount?: number
  quorum?: number
  txHash?: string
  error?: string
}

function phaseLabel(phase: ProjectCyclePhase | null | undefined): string {
  switch (phase) {
    case 'intake':
      return 'Intake (proposals open)'
    case 'senate':
      return 'Senate Vote'
    case 'member':
      return 'Member Vote + Retroactive Rewards'
    case 'idle':
      return 'Idle (between cycles)'
    default:
      return 'Unknown'
  }
}

const plural = (n: number) => `${n} project${n === 1 ? '' : 's'}`

/** For a reply that isn't ours: a gateway timeout answers with a web page, not JSON. */
const noAnswer = (status: number) =>
  `The request failed (${status}). It may have partly gone through, so check before trying again.`

// EB-only operator panel. Renders nothing for non-EB members.
//
// The per-cycle defaults live in `PROJECT_CYCLE` (`const/config.ts`). This
// panel lets an operator advance the LIVE cycle phase (Senate → Member →
// wrap-up) without a redeploy — the "Cycle Phase" card runs the required
// on-chain calls (Senate `tallyVotes`, Member Vote tally) and flips a phase
// override stored in Upstash KV (see `lib/operator/cyclePhase.ts`). It also
// lets an operator attach a final report and mark projects eligible for
// retroactive rewards.
export default function OperatorPanel({
  proposals,
  currentProjects,
  pastProjects,
  onAfterChange,
}: Props) {
  const { isExecutive } = useIsExecutive()
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [modalProject, setModalProject] = useState<Project | null>(null)
  const [clearProgress, setClearProgress] = useState<ClearProgress | null>(null)
  const [isClearing, setIsClearing] = useState(false)

  // Cycle phase advance
  const [phaseInfo, setPhaseInfo] = useState<PhaseInfo | null>(null)
  const [phaseUnread, setPhaseUnread] = useState(false)
  const [advancing, setAdvancing] = useState(false)
  const [tallying, setTallying] = useState(false)
  const [advanceResult, setAdvanceResult] = useState<any | null>(null)

  const loadPhase = () => {
    setPhaseUnread(false)
    fetch('/api/operator/phase-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setPhaseInfo(data as PhaseInfo)
        else setPhaseUnread(true)
      })
      .catch((err) => {
        console.warn('phase-status fetch failed:', err)
        setPhaseUnread(true)
      })
  }

  useEffect(() => {
    if (!isExecutive) return
    loadPhase()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExecutive])

  const previewAdvance = async () => {
    setAdvancing(true)
    setAdvanceResult(null)
    try {
      const res = await fetch('/api/operator/advance-phase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun: true }),
      })
      const json = await res.json().catch(() => null)
      setAdvanceResult(json)
      if (!res.ok || !json) throw new Error(json?.error || `The preview failed (${res.status}).`)
      toast.success('Preview ready. Nothing has changed yet.', {
        style: toastStyle,
      })
    } catch (err: any) {
      toast.error(err?.message || 'The preview failed. Try again.', { style: toastStyle })
    } finally {
      setAdvancing(false)
    }
  }

  const doAdvance = async (force = false) => {
    const phase = phaseInfo?.livePhase
    const confirmMsg =
      phase === 'intake'
        ? 'Open the Senate Vote? Senators will be able to vote Yes/No on each proposal.'
        : phase === 'senate'
        ? 'Close the Senate Vote ON-CHAIN (tally every pending proposal), then open the Member Vote + Retroactive rewards?'
        : phase === 'member'
        ? 'Wrap up the cycle (close the Member Vote UI)? Make sure the Member Vote on-chain tally has already been run.'
        : 'Advance the cycle phase?'
    if (!window.confirm(confirmMsg + (force ? '\n\nFORCING past blockers.' : ''))) return
    setAdvancing(true)
    try {
      const res = await fetch('/api/operator/advance-phase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      })
      const json = await res.json().catch(() => null)
      setAdvanceResult(json)
      if (!res.ok) {
        if (res.status === 409) {
          toast.error('Not advanced. See what is in the way, then force it only if you mean to.', {
            style: toastStyle,
          })
          return
        }
        throw new Error(json?.error || noAnswer(res.status))
      }
      if (!json) throw new Error(noAnswer(res.status))
      toast.success(`The live phase is now ${phaseLabel(json.newPhase)}.`, {
        style: toastStyle,
        duration: 5000,
      })
      loadPhase()
      onAfterChange?.()
    } catch (err: any) {
      toast.error(err?.message || 'The phase was not advanced. Try again.', { style: toastStyle })
    } finally {
      setAdvancing(false)
    }
  }

  const resetToConfig = async () => {
    if (
      !window.confirm(
        `Clear the live phase override and follow the config default (${phaseLabel(
          phaseInfo?.configPhase
        )})?`
      )
    )
      return
    setAdvancing(true)
    try {
      const res = await fetch('/api/operator/advance-phase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      })
      const json = await res.json().catch(() => null)
      setAdvanceResult(json)
      if (!res.ok || !json) throw new Error(json?.error || noAnswer(res.status))
      toast.success(`The live phase is back to ${phaseLabel(json.newPhase)}.`, {
        style: toastStyle,
        duration: 5000,
      })
      loadPhase()
      onAfterChange?.()
    } catch (err: any) {
      toast.error(err?.message || 'The phase was not reset. Try again.', { style: toastStyle })
    } finally {
      setAdvancing(false)
    }
  }

  const runMemberTally = async () => {
    if (
      !window.confirm(
        'Run the Member Vote on-chain tally now? This flips winning projects to active on-chain.'
      )
    )
      return
    setTallying(true)
    try {
      const { quarter, year } = getProposalCycle()
      const res = await fetch('/api/proposals/vote', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quarter, year }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok)
        throw new Error(
          json?.error ||
            (res.status === 504
              ? 'The tally timed out (504). Some projects may already be updated, so check the server logs before running it again.'
              : `The tally failed (${res.status}).`)
        )
      toast.success('The Member Vote is tallied on-chain.', {
        style: toastStyle,
        duration: 5000,
      })
      if (json?.snapshot?.warning)
        toast.error(json.snapshot.warning, { style: toastStyle, duration: 30_000 })
      onAfterChange?.()
    } catch (err: any) {
      toast.error(err?.message || 'The Member Vote tally failed. Try again.', {
        style: toastStyle,
      })
    } finally {
      setTallying(false)
    }
  }

  const allProjects = useMemo(
    () => [...currentProjects, ...pastProjects, ...proposals],
    [currentProjects, pastProjects, proposals]
  )

  const projectMap = useMemo(() => {
    const m = new Map<string, Project>()
    for (const p of allProjects) m.set(String(p.id), p)
    return m
  }, [allProjects])

  // Cohort = every project currently flagged eligible across both
  // currentProjects and pastProjects. Past quarters' projects can carry
  // a stale `eligible = 1` if the prior cycle was never explicitly
  // cleared, and the bulk action exists precisely to retire them.
  const eligibleCohort = useMemo(
    () =>
      [...currentProjects, ...pastProjects]
        .filter((p) => p.eligible === 1)
        .sort((a, b) => b.id - a.id),
    [currentProjects, pastProjects]
  )

  const clearCohort = async () => {
    if (eligibleCohort.length === 0) {
      toast.error('No projects are up for rewards, so there is nothing to clear.', {
        style: toastStyle,
      })
      return
    }
    const confirmed = window.confirm(
      `Clear ${eligibleCohort.length} project(s) from the retro cohort?\n\n` +
        `Each will be set eligible = 0 and (if still active) active = ended, ` +
        `removing it from both the Retroactives and Active tabs.`
    )
    if (!confirmed) return

    setIsClearing(true)
    setClearProgress({
      total: eligibleCohort.length,
      done: 0,
      failed: [],
    })

    // Sequential rather than parallel: the HSM signer rate-limits and
    // ordered submission keeps the on-chain history readable.
    for (const project of eligibleCohort) {
      try {
        const res = await fetch('/api/operator/project-add-to-retroactives', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: project.id,
            markEligible: false,
            // Also retire it from the current pool so it doesn't linger in the
            // Active tab (which lists active === PROJECT_ACTIVE projects that
            // aren't eligible). Skip the extra write for projects that are
            // already inactive.
            markInactive: Number(project.active) === PROJECT_ACTIVE,
          }),
        })
        const json = await res.json().catch(() => null)
        if (!res.ok || !json) {
          throw new Error(json?.error || `The request failed (${res.status}).`)
        }
        setClearProgress((prev) =>
          prev
            ? { ...prev, done: prev.done + 1 }
            : { total: eligibleCohort.length, done: 1, failed: [] }
        )
      } catch (err: any) {
        console.error(`Clear cohort failed for project ${project.id}:`, err)
        setClearProgress((prev) =>
          prev
            ? {
                ...prev,
                done: prev.done + 1,
                failed: [
                  ...prev.failed,
                  {
                    projectId: project.id,
                    error: err?.message || 'unknown',
                  },
                ],
              }
            : prev
        )
      }
    }
    setIsClearing(false)
    setClearProgress((finalProgress) => {
      if (!finalProgress) return finalProgress
      const successCount = finalProgress.done - finalProgress.failed.length
      if (finalProgress.failed.length === 0) {
        toast.success(`${plural(successCount)} taken out of the rewards.`, {
          style: toastStyle,
        })
      } else {
        toast.error(
          `${successCount} of ${plural(
            finalProgress.total
          )} cleared. The rest are listed in the panel.`,
          { style: toastStyle }
        )
      }
      return finalProgress
    })
    onAfterChange?.()
  }

  if (!isExecutive) return null

  const cycle = phaseInfo && `Q${phaseInfo.quarter} ${phaseInfo.year}`
  const isOverridden = phaseInfo !== null && phaseInfo.livePhase !== phaseInfo.configPhase
  const blockers: SenateTallyRow[] = advanceResult?.blockers ?? []
  const tally: SenateTallyRow[] = advanceResult?.senateTally ?? []

  return (
    <section id="operator-panel" className={`${tools.box} ${styles.panel}`}>
      <h2 className={tools.title}>Operator panel</h2>
      <p className={tools.text}>
        Only Executive Branch members see this. On-chain actions here are signed by the owner wallet
        on our server (GCP HSM), not by yours.
      </p>

      <div className={tools.tool}>
        <h3 className={tools.heading}>Cycle phase</h3>
        {phaseUnread && (
          <>
            <p className={tools.text} role="alert">
              {phaseInfo
                ? 'The live phase could not be read again, so this may be out of date.'
                : 'The live phase could not be read.'}
            </p>
            <div className={tools.buttons}>
              <button type="button" className={form.small} onClick={loadPhase}>
                Try again
              </button>
            </div>
          </>
        )}
        {!phaseInfo && !phaseUnread && (
          <p className={tools.text} role="status">
            Reading the live phase…
          </p>
        )}
        {phaseInfo && (
          <>
            <p className={tools.text}>
              Live now: <strong>{phaseLabel(phaseInfo.livePhase)}</strong>, {cycle}.
            </p>
            {isOverridden && (
              <p className={`${tools.text} ${tools.warn}`}>
                This was set from the panel. The default in the code is{' '}
                {phaseLabel(phaseInfo.configPhase)}.
                {phaseInfo.override?.setBy
                  ? ` Set by ${phaseInfo.override.setBy.slice(0, 6)}….`
                  : ''}
              </p>
            )}
            {phaseInfo.overrideIsStale && (
              <p className={`${tools.text} ${tools.warn}`}>
                A phase set in an earlier cycle is being ignored, so the default in the code
                applies.
              </p>
            )}

            {phaseInfo.livePhase === 'intake' && (
              <>
                <p className={tools.text}>
                  Collecting {cycle} proposals. Submit by{' '}
                  {formatSubmissionWindowClose(getSubmissionWindowClose()).label}; edits close{' '}
                  {PROJECT_CYCLE.editingDeadline}; the Senate Vote opens {PROJECT_CYCLE.votingDate}.
                </p>
                <div className={tools.buttons}>
                  <button
                    type="button"
                    onClick={previewAdvance}
                    disabled={advancing}
                    className={form.small}
                  >
                    {advancing ? 'Working…' : 'Preview (dry run)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => doAdvance(false)}
                    disabled={advancing}
                    className={`${form.small} ${tools.main}`}
                  >
                    {advancing ? 'Working…' : 'Open Senate Vote'}
                  </button>
                </div>
              </>
            )}

            {phaseInfo.livePhase === 'senate' && (
              <>
                <p className={tools.text}>
                  Closing the Senate Vote signs <code>tallyVotes(mdp)</code> for every pending{' '}
                  {cycle} proposal, then opens the Member Vote and the retroactive rewards.
                </p>
                <div className={tools.buttons}>
                  <button
                    type="button"
                    onClick={previewAdvance}
                    disabled={advancing}
                    className={form.small}
                  >
                    {advancing ? 'Working…' : 'Preview (dry run)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => doAdvance(false)}
                    disabled={advancing}
                    className={`${form.small} ${tools.main}`}
                  >
                    {advancing ? 'Working…' : 'Close Senate and open Member Vote'}
                  </button>
                </div>
              </>
            )}

            {phaseInfo.livePhase === 'member' && (
              <>
                <p className={tools.text}>
                  Run the Member Vote tally first: it makes the winning projects active on-chain.
                  Then wrap up, which closes the vote on the site.
                </p>
                <div className={tools.buttons}>
                  <button
                    type="button"
                    onClick={runMemberTally}
                    disabled={tallying}
                    className={`${form.small} ${tools.main}`}
                  >
                    {tallying ? 'Tallying…' : 'Run Member Vote tally'}
                  </button>
                  <button
                    type="button"
                    onClick={() => doAdvance(false)}
                    disabled={advancing}
                    className={`${form.small} ${tools.danger}`}
                  >
                    {advancing ? 'Working…' : 'Wrap up cycle'}
                  </button>
                </div>
              </>
            )}

            {phaseInfo.livePhase === 'idle' && (
              <p className={tools.text}>
                To start the next cycle, edit <code>PROJECT_CYCLE</code> in{' '}
                <code>const/config.ts</code> (new quarter, budget, retro pool, phase: intake) and
                deploy.
              </p>
            )}

            {isOverridden && (
              <div className={tools.buttons}>
                <button
                  type="button"
                  onClick={resetToConfig}
                  disabled={advancing}
                  className={form.small}
                >
                  Reset to config default
                </button>
              </div>
            )}

            {advanceResult?.dryRun && blockers.length === 0 && (
              <p className={tools.text}>Preview: nothing is in the way of the next phase.</p>
            )}

            {blockers.length > 0 && (
              <div className={styles.result}>
                <p className={tools.bad}>
                  {advanceResult.success
                    ? 'The phase was forced past these:'
                    : 'These are in the way of the next phase:'}
                </p>
                <ul className={tools.list}>
                  {blockers.map((b) => (
                    <li key={b.mdp}>
                      {/* The editing window blocks too, and it isn't a proposal. */}
                      {b.mdp > 0
                        ? `MDP-${b.mdp}${b.name ? `, ${b.name}` : ''}: ${b.status}`
                        : b.name}
                      {b.status === 'below-quorum' && b.voteCount != null && b.quorum != null
                        ? `, ${b.voteCount} of ${b.quorum} votes needed`
                        : ''}
                      {b.error ? `. ${b.error}` : ''}
                    </li>
                  ))}
                </ul>
                {(phaseInfo.livePhase === 'intake' || phaseInfo.livePhase === 'senate') && (
                  <div className={tools.buttons}>
                    <button
                      type="button"
                      onClick={() => doAdvance(true)}
                      disabled={advancing}
                      className={`${form.small} ${tools.danger}`}
                    >
                      Force advance past blockers
                    </button>
                  </div>
                )}
              </div>
            )}

            {tally.length > 0 && (
              <details className={tools.more}>
                <summary>
                  Senate tally, {tally.length} proposal{tally.length === 1 ? '' : 's'}
                  {advanceResult.dryRun ? ' (preview)' : ''}
                </summary>
                <ul className={tools.list}>
                  {tally.map((r) => (
                    <li key={r.mdp}>
                      MDP-{r.mdp}
                      {r.name ? `, ${r.name}` : ''}: {r.status}
                      {r.approvalCount != null && r.voteCount != null
                        ? `, ${r.approvalCount} of ${r.voteCount} in favor`
                        : ''}
                      {r.txHash ? ', sent on-chain' : ''}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>

      <div className={tools.tool}>
        <h3 className={tools.heading}>Add final report and mark eligible</h3>
        <p className={tools.text}>
          Add a project’s final report and reward split, and put it up for retroactive rewards.
        </p>
        <div className={tools.fields}>
          <div>
            <label htmlFor="operator-project" className={form.label}>
              Project
            </label>
            <select
              id="operator-project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className={form.field}
            >
              <option value="">Choose a project</option>
              {[...currentProjects, ...pastProjects]
                .slice()
                .sort((a, b) => b.id - a.id)
                .map((p) => {
                  const label = `#${p.id} ${p.name} (Q${p.quarter} ${p.year})`
                  const truncated = label.length > 60 ? label.slice(0, 57) + '…' : label
                  return (
                    <option key={p.id} value={String(p.id)} title={label}>
                      {truncated}
                    </option>
                  )
                })}
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              const proj = projectMap.get(selectedProjectId)
              if (!proj) {
                toast.error('Choose a project first.', { style: toastStyle })
                return
              }
              setModalProject(proj)
            }}
            className={form.small}
          >
            Open
          </button>
        </div>
      </div>

      <div className={tools.tool}>
        <h3 className={tools.heading}>Clear retro cohort</h3>
        <p className={tools.text}>
          Takes every project off the retroactive rewards (<code>eligible = 0</code>) and ends any
          still running (<code>active = 0</code>), so they leave the Rewards and Active tabs. Do
          this after a cycle’s reward vote has closed and the payouts are settled, and before
          marking next cycle’s projects.
        </p>
        {eligibleCohort.length === 0 ? (
          <p className={tools.text}>
            No projects are up for rewards now, so there is nothing to clear.
          </p>
        ) : (
          <details className={tools.more}>
            <summary>See the {plural(eligibleCohort.length)} this clears</summary>
            <ul className={tools.list}>
              {eligibleCohort.map((p) => (
                <li key={p.id}>
                  #{p.id} {p.name} (Q{p.quarter} {p.year})
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className={tools.buttons}>
          <button
            type="button"
            onClick={clearCohort}
            disabled={isClearing || eligibleCohort.length === 0}
            className={`${form.small} ${tools.danger}`}
          >
            {isClearing
              ? `Clearing ${clearProgress?.done ?? 0} of ${clearProgress?.total ?? 0}…`
              : eligibleCohort.length === 0
              ? 'Clear retro cohort'
              : `Clear ${plural(eligibleCohort.length)}`}
          </button>
        </div>
        {clearProgress && !isClearing && (
          <div className={styles.result} role="status">
            <p>
              {clearProgress.done - clearProgress.failed.length} of {plural(clearProgress.total)}{' '}
              cleared.
              {clearProgress.failed.length > 0 && ' These failed:'}
            </p>
            {clearProgress.failed.length > 0 && (
              <ul className={`${tools.list} ${tools.bad}`}>
                {clearProgress.failed.map((f) => (
                  <li key={f.projectId}>
                    #{f.projectId}: {f.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {modalProject && (
        <AddToRetroactivesModal
          project={modalProject}
          onClose={() => setModalProject(null)}
          onSuccess={() => {
            onAfterChange?.()
          }}
        />
      )}
    </section>
  )
}
