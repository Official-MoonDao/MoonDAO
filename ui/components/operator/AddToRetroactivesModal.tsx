import { useId, useState } from 'react'
import toast from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { Project } from '@/lib/project/useProjectData'
import tools from '@/components/admin/AdminTools.module.css'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import SiteDialog from '@/components/layout/SiteDialog'

type Props = {
  project: Project
  onClose: () => void
  onSuccess?: () => void
}

type SignStatus = 'idle' | 'submitting' | 'success' | 'error'
type EligibleAction = 'noop' | 'set' | 'clear'
type ActiveAction = 'noop' | 'activate' | 'deactivate'

// Tableland / client project rows sometimes deliver JSON columns already
// parsed as objects. Textareas need a string, so stringify when needed.
function asEditableJsonString(value: unknown): string {
  if (value == null || value === '') return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return ''
  }
}

function tryParseJson(value: string): unknown | undefined | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

const plural = (n: number) => `${n} transaction${n === 1 ? '' : 's'}`

const EXPLORER = process.env.NEXT_PUBLIC_CHAIN?.toLowerCase().includes('sepolia')
  ? 'https://sepolia.arbiscan.io'
  : 'https://arbiscan.io'

function Choices<T extends string>({
  legend,
  current,
  name,
  value,
  onChange,
  disabled,
  options,
}: {
  legend: string
  /** What is on record now. */
  current: string
  name: string
  value: T
  onChange: (value: T) => void
  disabled: boolean
  options: { value: T; label: string; note?: string }[]
}) {
  return (
    <fieldset className={tools.choices}>
      <legend>
        {legend} <span>(now {current})</span>
      </legend>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            disabled={disabled}
          />
          <span>
            {option.label}
            {option.note && <small>{option.note}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export default function AddToRetroactivesModal({ project, onClose, onSuccess }: Props) {
  const id = useId()
  const [finalReportLink, setFinalReportLink] = useState(
    typeof project.finalReportLink === 'string' ? project.finalReportLink : ''
  )
  const [rewardDistribution, setRewardDistribution] = useState(() =>
    asEditableJsonString(project.rewardDistribution)
  )
  const [upfrontPayments, setUpfrontPayments] = useState(() =>
    asEditableJsonString(project.upfrontPayments)
  )
  // Default: if the project isn't yet eligible, propose adding it; if it
  // already is, propose no change (the operator can flip to "clear" to
  // retire it from the closed cycle's cohort).
  const [eligibleAction, setEligibleAction] = useState<EligibleAction>(
    project.eligible === 1 ? 'noop' : 'set'
  )
  // Tri-state active flag: leave unchanged, set to PROJECT_ACTIVE (2, so it
  // joins the current pool), or set to not-active (0, PROJECT_ENDED — for a
  // project that's no longer running but isn't a retro-reward candidate).
  // Default proposes activating a not-yet-active project, matching the prior
  // checkbox behavior.
  const [activeAction, setActiveAction] = useState<ActiveAction>(
    Number(project.active) === PROJECT_ACTIVE ? 'noop' : 'activate'
  )
  const [status, setStatus] = useState<SignStatus>('idle')
  const [resultTxs, setResultTxs] = useState<Array<{ label: string; hash: string }>>([])

  const distroParsed = rewardDistribution ? tryParseJson(rewardDistribution) : null
  const distroInvalid = rewardDistribution.trim().length > 0 && distroParsed === undefined
  const upfrontParsed = upfrontPayments ? tryParseJson(upfrontPayments) : null
  const upfrontInvalid = upfrontPayments.trim().length > 0 && upfrontParsed === undefined

  const submit = async () => {
    if (distroInvalid) {
      toast.error('The reward split must be valid JSON.', { style: toastStyle })
      document.getElementById(`${id}-split`)?.focus()
      return
    }
    if (upfrontInvalid) {
      toast.error('The upfront payments must be valid JSON.', { style: toastStyle })
      document.getElementById(`${id}-upfront`)?.focus()
      return
    }
    if (
      !finalReportLink &&
      !rewardDistribution &&
      !upfrontPayments &&
      eligibleAction === 'noop' &&
      activeAction === 'noop'
    ) {
      toast.error('There is nothing to change. Fill in a field or choose an option first.', {
        style: toastStyle,
      })
      return
    }

    setStatus('submitting')
    setResultTxs([])
    // Guard against the request never settling (e.g. an RPC/HSM stall on the
    // server) leaving the button stuck on "Sending…" forever. If we hit the
    // timeout the txs may still land on-chain, so we tell the operator to
    // check the explorer rather than implying nothing happened.
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 90_000)
    try {
      const body: Record<string, any> = {
        projectId: project.id,
      }
      if (activeAction === 'activate') body.markActive = true
      else if (activeAction === 'deactivate') body.markInactive = true
      if (eligibleAction === 'set') body.markEligible = true
      else if (eligibleAction === 'clear') body.markEligible = false
      if (finalReportLink) body.finalReportLink = finalReportLink
      if (rewardDistribution) body.rewardDistribution = rewardDistribution
      if (upfrontPayments) body.upfrontPayments = upfrontPayments

      const res = await fetch('/api/operator/project-add-to-retroactives', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      // A gateway timeout answers with a web page, not JSON.
      const json = await res.json().catch(() => null)
      if (!res.ok || !json) {
        // A batch that fails partway has already sent the ones before.
        setResultTxs(json?.submittedTxs || [])
        throw new Error(
          json?.error ||
            `The request failed (${res.status}). Some of it may have gone through, so check the block explorer before trying again.`
        )
      }
      setResultTxs(json.txs || [])
      setStatus('success')
      toast.success(`${plural(json.txs?.length || 0)} sent.`, {
        style: toastStyle,
      })
      onSuccess?.()
    } catch (err: any) {
      console.error('AddToRetroactivesModal submit failed:', err)
      const message =
        err?.name === 'AbortError'
          ? 'This is taking too long. The transactions may still go through, so check the block explorer before trying again.'
          : err?.message || 'The transactions were not sent. Try again.'
      toast.error(message, {
        style: toastStyle,
      })
      setStatus('error')
    } finally {
      clearTimeout(timeoutId)
    }
  }

  const isSubmitting = status === 'submitting'

  return (
    <SiteDialog
      id="add-to-retroactives-modal"
      title="Report and rewards"
      intro={`#${project.id} ${project.name}, Q${project.quarter} ${project.year}`}
      onClose={onClose}
      footer={
        <div className={form.actions}>
          <button type="button" onClick={submit} disabled={isSubmitting} className={home.button}>
            {isSubmitting ? 'Sending…' : 'Sign and send'}
          </button>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={home.ghost}>
            Close
          </button>
        </div>
      }
    >
      <div className={form.form}>
        <p className={form.notice}>
          Sent on-chain by the owner wallet on our server (GCP HSM). A field left empty keeps what
          is on record.
        </p>

        <div>
          <label htmlFor={`${id}-report`} className={form.label}>
            Final report <span>(Google Doc link)</span>
          </label>
          <input
            id={`${id}-report`}
            type="url"
            value={finalReportLink}
            onChange={(e) => setFinalReportLink(e.target.value)}
            placeholder="https://docs.google.com/document/d/..."
            className={form.field}
            disabled={isSubmitting}
          />
          {project.finalReportLink && (
            <p className={form.hint}>On record: {project.finalReportLink}</p>
          )}
        </div>

        <div>
          <label htmlFor={`${id}-split`} className={form.label}>
            Reward split <span>(JSON, optional)</span>
          </label>
          <textarea
            id={`${id}-split`}
            value={rewardDistribution}
            onChange={(e) => setRewardDistribution(e.target.value)}
            rows={3}
            placeholder={'{"0xabc...":60,"0xdef...":40}'}
            className={form.field}
            aria-invalid={distroInvalid}
            aria-describedby={distroInvalid ? `${id}-split-error` : undefined}
            disabled={isSubmitting}
          />
          {distroInvalid && (
            <p id={`${id}-split-error`} className={form.error}>
              This isn’t valid JSON.
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${id}-upfront`} className={form.label}>
            Upfront payments <span>(JSON, optional)</span>
          </label>
          <textarea
            id={`${id}-upfront`}
            value={upfrontPayments}
            onChange={(e) => setUpfrontPayments(e.target.value)}
            rows={3}
            placeholder={'{"0xabc...":10,"0xdef...":5,"vMOONEY":{"0xabc...":10000}}'}
            className={form.field}
            aria-invalid={upfrontInvalid}
            aria-describedby={upfrontInvalid ? `${id}-upfront-error` : undefined}
            disabled={isSubmitting}
          />
          {upfrontInvalid && (
            <p id={`${id}-upfront-error`} className={form.error}>
              This isn’t valid JSON.
            </p>
          )}
        </div>

        <Choices<EligibleAction>
          legend="Retroactive rewards"
          current={`eligible = ${project.eligible}`}
          name="eligible-action"
          value={eligibleAction}
          onChange={setEligibleAction}
          disabled={isSubmitting}
          options={[
            { value: 'noop', label: 'Leave as it is' },
            {
              value: 'set',
              label: 'Put up for rewards (eligible = 1)',
              note: project.eligible === 1 ? 'It already is.' : undefined,
            },
            {
              value: 'clear',
              label: 'Take off the rewards (eligible = 0)',
              note: project.eligible !== 1 ? 'It isn’t up for rewards now.' : undefined,
            },
          ]}
        />

        <Choices<ActiveAction>
          legend="Status"
          current={`active = ${project.active}`}
          name="active-action"
          value={activeAction}
          onChange={setActiveAction}
          disabled={isSubmitting}
          options={[
            { value: 'noop', label: 'Leave as it is' },
            {
              value: 'activate',
              label: 'Active (active = 2)',
              note: `Needed for it to appear in the current pool.${
                Number(project.active) === PROJECT_ACTIVE ? ' It already is.' : ''
              }`,
            },
            {
              value: 'deactivate',
              label: 'Not active (active = 0)',
              note: `No longer running, and not up for rewards.${
                Number(project.active) !== PROJECT_ACTIVE ? ' It isn’t active now.' : ''
              }`,
            },
          ]}
        />

        {resultTxs.length > 0 && (
          <div
            className={form.notice}
            data-tone={status === 'error' ? 'bad' : 'good'}
            role="status"
          >
            <p>
              <strong>
                {status === 'error'
                  ? `${plural(resultTxs.length)} sent before it failed`
                  : `${plural(resultTxs.length)} sent`}
              </strong>
            </p>
            <ul className={tools.list}>
              {resultTxs.map((t) => (
                <li key={t.hash}>
                  <a
                    href={`${EXPLORER}/tx/${t.hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className={tools.link}
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </SiteDialog>
  )
}
