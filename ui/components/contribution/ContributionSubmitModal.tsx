import { getAccessToken, useWallets } from '@privy-io/react-auth'
import confetti from 'canvas-confetti'
import ContributionsABI from 'const/abis/Contributions.json'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useEffect, useState } from 'react'
import {
  parseEventLogs,
  prepareContractCall,
  prepareEvent,
  sendTransaction,
  waitForReceipt,
} from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { usePrizeChainCitizen } from '@/lib/citizen/usePrizeChainCitizen'
import type { Contribution } from '@/lib/contributions/getSheetContributions'
import {
  CONTRIBUTION_AREAS,
  DESCRIPTION_FORM_MAX_BYTES,
  MAX_LINKS,
  TITLE_MAX_BYTES,
  areaCode,
  areaLabel,
  contributionsTable,
  encodeLinks,
  sqlTextBytes,
  utf8Bytes,
  validateContribution,
  type ContributionFieldErrors,
} from '@/lib/contributions/onchain'
import { RECEIPT_WAIT_BLOCKS, ensureWalletOnChain } from '@/lib/contributions/walletChain'
import { waitForRowById } from '@/lib/tableland/waitForRow'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import home from '@/components/home/citizen/CitizenHome.module.css'
import SiteDialog from '@/components/layout/SiteDialog'
import styles from './Contributions.module.css'

const submittedEvent = prepareEvent({
  signature:
    'event ContributionSubmitted(uint256 indexed id, uint256 indexed cycleId, address indexed author)',
})

/** Contract reverts arrive as text. Turn the ones a citizen can act on into advice. */
function submitErrorMessage(err: any): string {
  const text = `${err?.shortMessage ?? ''} ${err?.message ?? ''}`
  if (/CapReached/.test(text))
    return "You've reached this quarter's submission limit. Combine related work into one entry."
  if (/NotCitizen/.test(text)) return 'This account does not have an active Citizenship.'
  if (/TextTooLong/.test(text)) return 'One of the fields is too long.'
  if (/EmptyField/.test(text)) return 'Fill in the title, area and description.'
  if (/NotAuthor/.test(text)) return 'Only the account that submitted this entry can change it.'
  if (/CycleClosedForEdits/.test(text))
    return 'This quarter has closed, so its entries can no longer change.'
  if (/NotFound/.test(text)) return 'This entry no longer exists.'
  if (/Transaction not found after/.test(text))
    return "Your wallet hasn't sent this yet. Check its activity before trying again, so it isn't sent twice."
  if (/rejected|denied/i.test(text)) return 'The signature was cancelled.'
  if (err?.shortMessage) return err.shortMessage
  // Our own messages (gas sponsor) are short. Raw RPC errors are not.
  const message = typeof err?.message === 'string' ? err.message : ''
  return message && message.length < 200 ? message : 'Could not save your contribution. Try again.'
}

/** Tops up gas for an embedded wallet with no ETH. A funded wallet passes straight through. */
async function sponsorGas(wallet: string, chainId: number) {
  const accessToken = await getAccessToken().catch(() => null)
  const res = await fetch('/api/contributions/sponsor-gas', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ wallet, chainId }),
  })
  if (!res.ok) {
    // The auth check answers 401 with no message when the session has expired.
    if (res.status === 401) throw new Error('Your sign-in has expired. Sign in again to submit.')
    const body = await res.json().catch(() => ({}))
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'Could not cover gas for this change.'
    )
  }
}

function useContributionsContract() {
  const chain = DEFAULT_CHAIN_V5
  const table = contributionsTable(getChainSlug(chain))
  const contract = useContract({
    address: table?.address ?? '',
    chain,
    abi: ContributionsABI as any,
  })
  return { chain, table, contract }
}

function fireSubmitConfetti() {
  confetti({
    particleCount: 150,
    spread: 100,
    origin: { y: 0.6 },
    shapes: ['circle', 'star'],
    colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
    // Draw above the modal overlay.
    zIndex: 10001,
  })
}

function ByteCounter({ used, max }: { used: number; max: number }) {
  const left = max - used
  return (
    <span className={styles.counter} data-tight={left < max * 0.1 || undefined}>
      {left < 0 ? `${-left} over` : `${left.toLocaleString()} left`}
    </span>
  )
}

// Shown in the empty box and gone as soon as they start typing. Senators see
// many "attended a town hall" entries; this steers people toward work with
// an outcome someone can check.
const DESCRIPTION_PLACEHOLDER = `Describe the completed work, your part in it, and its impact.

Good: "Published open-source research on lunar timekeeping: <link>"
Good: "Made an original post explaining why people should become Citizens: <link>"
Not enough on its own: "Attended town hall", "Voted on proposals"`

type Draft = { title: string; area: string; description: string; links: string[] }

const EMPTY: Draft = { title: '', area: '', description: '', links: [''] }

/** Survives closing the form, by accident or to go and look something up. */
let unsent = EMPTY

function savedDraft(entry: Contribution): Draft {
  const links = entry.linkList?.length ? entry.linkList : entry.links ? [entry.links] : ['']
  return {
    title: entry.title ?? '',
    area: areaCode(entry.area),
    description: entry.description ?? '',
    links,
  }
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <p id={id} className={styles.fieldError}>
      {children}
    </p>
  )
}

type ContributionSubmitModalProps = {
  setEnabled: (enabled: boolean) => void
  /** An onchain entry of the caller's own to change. Omit to submit a new one. */
  editing?: Contribution
  /** Called with the saved entry so the page can show it before the feed cache refreshes. */
  onSubmitted?: (contribution: Contribution) => void
  /** Takes the contributor to the matchups; offered after a new submission. */
  onEvaluate?: () => void
}

export default function ContributionSubmitModal({
  setEnabled,
  editing,
  onSubmitted,
  onEvaluate,
}: ContributionSubmitModalProps) {
  const account = useActiveAccount()
  const { wallets } = useWallets()
  const { chain, table, contract } = useContributionsContract()
  const citizen = usePrizeChainCitizen(chain)
  const isEdit = editing?.id != null

  const [draft, setDraft] = useState(editing ? savedDraft(editing) : unsent)
  const { title, area, description, links } = draft
  const change = (values: Partial<Draft>) => setDraft((last) => ({ ...last, ...values }))
  const [errors, setErrors] = useState<ContributionFieldErrors>({})
  const [status, setStatus] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [ackError, setAckError] = useState(false)

  useEffect(() => {
    if (!isEdit) unsent = done ? EMPTY : draft
  }, [isEdit, done, draft])

  const titleBytes = utf8Bytes(title.trim())
  const descriptionBytes = sqlTextBytes(description.trim())

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    const checked = validateContribution({ title, description, area, links })
    setErrors(checked.errors)
    setAckError(!acknowledged)
    const fields = ['title', 'area', 'description', 'links'] as const
    const invalid = fields.find((field) => checked.errors[field])
    if (invalid || !acknowledged) {
      document.getElementById(`contribution-${invalid ?? 'agree'}`)?.focus()
      return
    }
    if (!account || !contract || !table) return

    setError(null)
    setSubmitting(true)
    try {
      setStatus('Covering gas…')
      await sponsorGas(account.address, chain.id)

      await ensureWalletOnChain(wallets, account.address, chain)
      setStatus('Waiting for your confirmation…')
      const values = [title.trim(), description.trim(), area, encodeLinks(checked.links), '']
      const transaction = prepareContractCall({
        contract,
        method: (isEdit ? 'update' : 'submit') as string,
        params: isEdit ? [BigInt(editing!.id!), ...values] : values,
      })
      const sent = await sendTransaction({ transaction, account })
      const receipt = await waitForReceipt({ ...sent, maxBlocksWaitTime: RECEIPT_WAIT_BLOCKS })

      setStatus('Saving…')
      let id: number | null = isEdit ? editing!.id! : null
      if (!isEdit) {
        const [log] = parseEventLogs({ logs: receipt.logs, events: [submittedEvent] })
        id = log ? Number(log.args.id) : null
      }
      // An edit is already announced; only a new row waits for the table and posts.
      if (!isEdit && id != null) {
        await waitForRowById(table.name, 'id', id, { timeout: 30_000, cacheBusting: true })
        // Discord is a nice-to-have. The entry is already saved.
        fetch('/api/contributions/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        }).catch(() => {})
      }

      onSubmitted?.({
        ...editing,
        timestamp: editing?.timestamp ?? new Date().toISOString(),
        walletAddress: account.address,
        name: editing?.name ?? 'You',
        description: description.trim(),
        links: checked.links[0] ?? '',
        area: areaLabel(area),
        title: title.trim(),
        linkList: checked.links,
        ...(id != null ? { id } : {}),
      })
      if (!isEdit) fireSubmitConfetti()
      setDone(true)
    } catch (err: any) {
      setError(submitErrorMessage(err))
    } finally {
      setStatus(null)
      setSubmitting(false)
    }
  }

  let gate: React.ReactNode = null
  if (!table) {
    gate = <p>Contributions aren’t available on this network yet.</p>
  } else if (!account) {
    gate = <p>Sign in to submit a contribution.</p>
  } else if (citizen.isLoading) {
    gate = <p role="status">Checking your Citizenship…</p>
  } else if (citizen.lookupFailed) {
    gate = (
      <>
        <p>We couldn’t check your Citizenship.</p>
        <button type="button" onClick={citizen.retry} className={home.ghost}>
          Try again
        </button>
      </>
    )
  } else if (!citizen.isCitizen) {
    gate = (
      <p>
        {citizen.linkedCitizenAddress
          ? `Your Citizen is held by ${citizen.linkedCitizenAddress.slice(
              0,
              6
            )}…${citizen.linkedCitizenAddress.slice(-4)}. Switch to that wallet to submit.`
          : citizen.expired
          ? 'Your Citizenship has expired. Renew it to submit.'
          : 'Only Citizens can submit contributions.'}
      </p>
    )
  }

  return (
    <SiteDialog
      id="contribution-submit"
      title={
        done
          ? isEdit
            ? 'Your changes are saved'
            : 'Your work is in'
          : isEdit
          ? 'Edit your submission'
          : 'Submit your work'
      }
      onClose={() => setEnabled(false)}
    >
      {done ? (
        <div className={styles.dialogText}>
          <p>
            {isEdit
              ? 'Other people may see the old version for a few minutes.'
              : 'Citizens compare submissions through the quarter, and rewards go out after it closes. You can edit yours or submit more until then.'}
          </p>
          {!isEdit && onEvaluate ? (
            <>
              <p>Now do the same for others: compare two submissions at a time.</p>
              <div className={styles.dialogActions}>
                <button type="button" onClick={onEvaluate} className={home.button}>
                  Start comparing
                </button>
                <button type="button" onClick={() => setEnabled(false)} className={home.ghost}>
                  Not now
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={() => setEnabled(false)} className={home.button}>
              Done
            </button>
          )}
        </div>
      ) : gate ? (
        <div className={styles.dialogText}>{gate}</div>
      ) : (
        <form onSubmit={submit} className={styles.form} noValidate>
          <div>
            <div className={styles.fieldHead}>
              <label htmlFor="contribution-title">Title</label>
              <ByteCounter used={titleBytes} max={TITLE_MAX_BYTES} />
            </div>
            <input
              id="contribution-title"
              className={styles.field}
              value={title}
              onChange={(e) => change({ title: e.target.value })}
              placeholder="Ran the October onboarding call"
              aria-invalid={!!errors.title}
              aria-describedby="contribution-title-error"
            />
            <FieldError id="contribution-title-error">{errors.title}</FieldError>
          </div>

          <div>
            <div className={styles.fieldHead}>
              <label htmlFor="contribution-area">Area</label>
            </div>
            <select
              id="contribution-area"
              className={styles.field}
              value={area}
              onChange={(e) => change({ area: e.target.value })}
              aria-invalid={!!errors.area}
              aria-describedby="contribution-area-error"
            >
              <option value="" disabled>
                Pick the main area
              </option>
              {CONTRIBUTION_AREAS.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.label} ({a.hint})
                </option>
              ))}
            </select>
            <FieldError id="contribution-area-error">{errors.area}</FieldError>
          </div>

          <div>
            <div className={styles.fieldHead}>
              <label htmlFor="contribution-description">What did you do?</label>
              <ByteCounter used={descriptionBytes} max={DESCRIPTION_FORM_MAX_BYTES} />
            </div>
            <textarea
              id="contribution-description"
              className={styles.field}
              value={description}
              onChange={(e) => change({ description: e.target.value })}
              placeholder={DESCRIPTION_PLACEHOLDER}
              aria-invalid={!!errors.description}
              aria-describedby="contribution-description-error"
            />
            <FieldError id="contribution-description-error">{errors.description}</FieldError>
          </div>

          <fieldset>
            <legend>Where can people see it?</legend>
            <p id="contribution-links-note" className={styles.fieldNote}>
              Link to posts, documents, code, recordings or photos that open without signing in. For
              Google Docs, set sharing to &quot;Anyone with the link&quot;.
            </p>
            {links.map((link, i) => (
              <div key={i} className={styles.linkRow}>
                <input
                  id={i === 0 ? 'contribution-links' : undefined}
                  className={styles.field}
                  value={link}
                  inputMode="url"
                  aria-label={links.length > 1 ? `Link ${i + 1}` : 'Link'}
                  aria-invalid={!!errors.links}
                  aria-describedby="contribution-links-error contribution-links-note"
                  onChange={(e) =>
                    change({ links: links.map((l, j) => (j === i ? e.target.value : l)) })
                  }
                  placeholder="https://"
                />
                {links.length > 1 && (
                  <button
                    type="button"
                    className={styles.quiet}
                    aria-label={`Remove link ${i + 1}`}
                    onClick={() => change({ links: links.filter((_, j) => j !== i) })}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            <FieldError id="contribution-links-error">{errors.links}</FieldError>
            {links.length < MAX_LINKS && (
              <button
                type="button"
                className={styles.quiet}
                onClick={() => change({ links: [...links, ''] })}
              >
                Add another link
              </button>
            )}
          </fieldset>

          <div>
            <label className={styles.agree}>
              <input
                id="contribution-agree"
                type="checkbox"
                checked={acknowledged}
                aria-invalid={ackError}
                aria-describedby="contribution-agree-error"
                onChange={(e) => {
                  setAcknowledged(e.target.checked)
                  if (e.target.checked) setAckError(false)
                }}
              />
              <span>
                I understand this is public and permanently recorded. Editing or removing it later
                changes what the site shows, but earlier versions stay in the public record.
              </span>
            </label>
            <FieldError id="contribution-agree-error">
              {ackError ? 'Check the box above to continue.' : undefined}
            </FieldError>
          </div>

          {error && (
            <p role="alert" className={styles.fieldError}>
              {error}
            </p>
          )}

          <p role="status" className="sr-only">
            {status}
          </p>
          <button type="submit" disabled={submitting} className={home.button}>
            {status ?? (isEdit ? 'Save changes' : 'Submit')}
          </button>
        </form>
      )}
    </SiteDialog>
  )
}

type ContributionRemoveModalProps = {
  setEnabled: (enabled: boolean) => void
  /** An onchain entry of the caller's own. */
  contribution: Contribution
  onRemoved?: (id: number) => void
}

/** Deletes the caller's own entry while its quarter is open, freeing a slot under the cap. */
export function ContributionRemoveModal({
  setEnabled,
  contribution,
  onRemoved,
}: ContributionRemoveModalProps) {
  const account = useActiveAccount()
  const { wallets } = useWallets()
  const { chain, contract } = useContributionsContract()
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    if (status || !account || !contract || contribution.id == null) return
    setError(null)
    try {
      setStatus('Covering gas…')
      await sponsorGas(account.address, chain.id)
      await ensureWalletOnChain(wallets, account.address, chain)
      setStatus('Waiting for your confirmation…')
      const transaction = prepareContractCall({
        contract,
        method: 'remove' as string,
        params: [BigInt(contribution.id)],
      })
      const sent = await sendTransaction({ transaction, account })
      await waitForReceipt({ ...sent, maxBlocksWaitTime: RECEIPT_WAIT_BLOCKS })
      onRemoved?.(contribution.id)
      setEnabled(false)
    } catch (err: any) {
      setError(submitErrorMessage(err))
    } finally {
      setStatus(null)
    }
  }

  return (
    <SiteDialog
      id="contribution-remove"
      title="Remove this submission?"
      onClose={() => setEnabled(false)}
    >
      <div className={styles.dialogText}>
        <p>
          <strong>{contribution.title}</strong> comes off the site, and you can submit something
          else in its place this quarter. You can&apos;t undo this. The original stays in the public
          transaction history.
        </p>
        {!account && <p>Sign in to remove it.</p>}
        {error && (
          <p role="alert" className={styles.fieldError}>
            {error}
          </p>
        )}
        <p role="status" className="sr-only">
          {status}
        </p>
        <div className={styles.dialogActions}>
          <button
            type="button"
            onClick={remove}
            disabled={!!status || !account}
            className={home.button}
          >
            {status ?? 'Remove'}
          </button>
          <button type="button" onClick={() => setEnabled(false)} className={home.ghost}>
            Keep it
          </button>
        </div>
      </div>
    </SiteDialog>
  )
}
