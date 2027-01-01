import { SPONSORED_PRIZES, SPONSOR_PACKAGES, formatUSD } from 'const/prizeSponsorship'
import { ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import type { DealWithViews } from '@/lib/sponsors/dealStore'
import {
  DEAL_CHANGED,
  DEAL_DELETED,
  DEAL_LIMITS,
  DEAL_STAGES,
  DEAL_STAGE_LABELS,
  dealsDue,
  packageById,
  pitchPath,
  prizeBySlug,
  soldOutNote,
  sponsorEmailDraft,
  stageSummary,
  type DealInput,
  type DealStage,
} from '@/lib/sponsors/deals'
import { formatRenewalDate } from '@/lib/subscription/renewalPipeline'
import admin from '@/components/admin/Admin.module.css'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import confirm from '@/components/subscription/TeamPosts.module.css'
import list from './Renewals.module.css'
import styles from './Sponsors.module.css'

const NEW_DEAL: DealInput = {
  company: '',
  website: '',
  prize: 'touchdown',
  packageId: 'partner',
  stage: 'prospect',
  pitch: '',
  notes: '',
  contact: '',
  nextStep: '',
  nextStepDate: '',
}

/** Resolves to an error message, or null once the change is saved. */
export type SendAction = (body: Record<string, unknown>) => Promise<string | null>

function CopyButton({
  text,
  label,
  disabled = false,
}: {
  text: string
  label: string
  disabled?: boolean
}) {
  const [state, setState] = useState<'' | 'Copied' | 'Could not copy'>('')
  return (
    <span className={styles.copy}>
      <button
        type="button"
        disabled={disabled}
        className={form.small}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setState('Copied'),
            () => setState('Could not copy')
          )
        }
      >
        {label}
      </button>
      <span role="status">{state}</span>
    </span>
  )
}

/**
 * Asks before something that can't be undone. It opens below the button that was
 * pressed, so a double click never answers it.
 */
function Confirm({
  text,
  yes,
  no,
  disabled,
  onYes,
  onNo,
}: {
  text: string
  yes: string
  no: string
  disabled: boolean
  onYes: () => void
  onNo: () => void
}) {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  return (
    <div className={`${form.notice} ${confirm.confirm}`} data-tone="warn" role="alert">
      <p>{text}</p>
      <div>
        <button type="button" className={form.small} disabled={disabled} onClick={onYes}>
          {yes}
        </button>
        <button
          type="button"
          className={form.quiet}
          disabled={disabled}
          onClick={() => {
            onNo()
            opener?.focus()
          }}
        >
          {no}
        </button>
      </div>
    </div>
  )
}

function DealEditor({
  deal,
  deals,
  send,
  reload,
  saved,
  onSaved,
  onDirty,
  onDone,
}: {
  deal: DealWithViews | null
  deals: DealWithViews[]
  send: SendAction
  reload: () => Promise<string | null>
  saved: boolean
  onSaved: () => void
  onDirty: (dirty: boolean) => void
  onDone: () => void
}) {
  const [draft, setDraft] = useState<DealInput>(deal ?? NEW_DEAL)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Stays set until the latest version loads, whatever the form says meanwhile.
  const [stale, setStale] = useState(false)
  const [confirming, setConfirming] = useState<'delete' | 'unshare' | null>(null)
  const status = useRef<HTMLSpanElement>(null)
  const fieldId = useId()

  const set = (key: keyof DealInput) => (event: { target: { value: string } }) => {
    setDraft((prev) => ({ ...prev, [key]: event.target.value }))
  }
  const run = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    setConfirming(null)
    const problem = await send(body)
    setBusy(false)
    setError(problem)
    if (problem === DEAL_CHANGED || problem === DEAL_DELETED) setStale(true)
    if (problem === null && body.action !== 'delete') onSaved()
    return problem === null
  }
  const dirty = (Object.keys(NEW_DEAL) as (keyof DealInput)[]).some(
    (key) => draft[key] !== (deal ?? NEW_DEAL)[key]
  )
  // The row already shows this for the saved deal. Here it covers what is being typed.
  const spots = dirty ? soldOutNote({ ...draft, id: deal?.id }, deals) : null
  // This site's own address: a preview keeps its deals apart from the live site.
  const url = deal?.pitchToken ? `${window.location.origin}${pitchPath(deal.pitchToken)}` : null

  useEffect(() => {
    onDirty(dirty)
    return () => onDirty(false)
  }, [dirty, onDirty])
  // A save reloads this form, which would drop keyboard focus.
  useEffect(() => {
    if (saved) status.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const field = (key: keyof DealInput, label: string, control: ReactNode, hint?: string) => (
    <div>
      <label htmlFor={`${fieldId}-${key}`} className={form.label}>
        {label}
      </label>
      {control}
      {hint && (
        <p id={`${fieldId}-${key}-hint`} className={form.hint}>
          {hint}
        </p>
      )}
    </div>
  )
  const control = (key: keyof DealInput) => ({
    id: `${fieldId}-${key}`,
    className: form.field,
    value: draft[key],
    onChange: set(key),
    'data-testid': `deal-${key}`,
  })
  const input = (key: 'company' | 'website' | 'contact' | 'nextStep', label: string) =>
    field(key, label, <input {...control(key)} maxLength={DEAL_LIMITS[key]} />)

  return (
    <form
      className={styles.editor}
      onSubmit={async (event) => {
        event.preventDefault()
        const ok = await run({
          action: 'save',
          deal: draft,
          ...(deal ? { id: deal.id, updatedAt: deal.updatedAt } : {}),
        })
        if (ok && !deal) onDone()
      }}
    >
      <fieldset disabled={busy} className={`${form.form} ${styles.fields}`}>
        <div className={form.pair}>
          {input('company', 'Company')}
          {input('website', 'Website')}
          {field(
            'prize',
            'Prize',
            <select {...control('prize')}>
              {SPONSORED_PRIZES.map((prize) => (
                <option key={prize.slug} value={prize.slug}>
                  {prize.name}
                  {prize.status === 'preparing' ? ' (in preparation)' : ''}
                </option>
              ))}
            </select>
          )}
          {field(
            'packageId',
            'Sponsorship',
            <select {...control('packageId')}>
              {SPONSOR_PACKAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}, {formatUSD(item.priceUSD)}
                </option>
              ))}
            </select>
          )}
          {field(
            'stage',
            'Stage',
            <select {...control('stage')}>
              {DEAL_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {DEAL_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          )}
          {input('contact', 'Contact')}
          {input('nextStep', 'Next step')}
          {field(
            'nextStepDate',
            'Next step date',
            <input type="date" {...control('nextStepDate')} />
          )}
        </div>
        {field(
          'pitch',
          'Pitch',
          <textarea
            {...control('pitch')}
            rows={4}
            maxLength={DEAL_LIMITS.pitch}
            placeholder="Why this prize fits them, in two or three sentences."
            aria-describedby={`${fieldId}-pitch-hint`}
          />,
          `${draft.company || 'The company'} sees this on its page.`
        )}
        {field(
          'notes',
          'Private notes',
          <textarea
            {...control('notes')}
            rows={7}
            maxLength={DEAL_LIMITS.notes}
            aria-describedby={`${fieldId}-notes-hint`}
          />,
          'Only operators see these.'
        )}
      </fieldset>

      <div className={styles.row}>
        <button type="submit" disabled={busy || !dirty} className={home.button}>
          Save
        </button>
        {!deal && (
          <button type="button" className={home.ghost} onClick={onDone}>
            Cancel
          </button>
        )}
        <span ref={status} tabIndex={-1} role="status" className={styles.status}>
          {busy ? 'Working…' : saved && !dirty ? 'Saved' : ''}
        </span>
      </div>
      {spots && (
        <p className={form.notice} data-tone="warn" data-testid="deal-spots">
          {spots}
        </p>
      )}
      {error && (
        <div role="alert" className={`${form.notice} ${confirm.confirm}`} data-tone="bad">
          <p>{error}</p>
          {stale && (
            <>
              <p>
                Loading the latest version replaces what you typed, so copy anything you want to
                keep first.
              </p>
              <div>
                <button
                  type="button"
                  disabled={busy}
                  className={form.small}
                  onClick={async () => {
                    setBusy(true)
                    const problem = await reload()
                    setBusy(false)
                    setError(problem)
                  }}
                >
                  Load the latest version
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {deal && (
        <>
          <section className={styles.part}>
            <h4>Pitch page</h4>
            {url ? (
              <>
                <p className={admin.note}>
                  Live. Anyone with the link can open it.{' '}
                  {deal.views === 1 ? 'Read once.' : `Read ${deal.views} times.`}
                </p>
                <div className={styles.row}>
                  <CopyButton text={url} label="Copy link" />
                  <a
                    href={`${pitchPath(deal.pitchToken!)}?internal=1`}
                    target="_blank"
                    rel="noreferrer"
                    className={form.small}
                  >
                    Open without counting
                  </a>
                  <button
                    type="button"
                    disabled={busy || dirty}
                    aria-expanded={confirming === 'unshare'}
                    className={form.small}
                    onClick={() => setConfirming('unshare')}
                  >
                    Turn off
                  </button>
                </div>
                {confirming === 'unshare' && (
                  <Confirm
                    text="The link you sent stops working for good. Turning the page on again makes a new one."
                    yes="Yes, turn it off"
                    no="Keep it on"
                    disabled={busy || dirty}
                    onYes={() => run({ action: 'unshare', id: deal.id })}
                    onNo={() => setConfirming(null)}
                  />
                )}
              </>
            ) : (
              <>
                <p className={admin.note}>
                  {deal.pitch
                    ? 'Off. Turning it on makes a private link you can send.'
                    : 'Write and save a pitch, then you can turn on the page.'}
                </p>
                <div className={styles.row}>
                  <button
                    type="button"
                    disabled={busy || dirty || !deal.pitch}
                    className={form.small}
                    onClick={() => run({ action: 'share', id: deal.id, updatedAt: deal.updatedAt })}
                  >
                    Turn on pitch page
                  </button>
                </div>
              </>
            )}
          </section>
          <section className={styles.part}>
            <h4>Email draft</h4>
            <p className={`${form.notice} ${styles.email}`} data-testid="deal-email">
              {sponsorEmailDraft(draft, url)}
            </p>
            <div className={styles.row}>
              <CopyButton
                text={sponsorEmailDraft(draft, url)}
                label={dirty ? 'Save, then copy email' : 'Copy email'}
                disabled={dirty}
              />
            </div>
          </section>
          <section className={styles.part}>
            <button
              type="button"
              disabled={busy}
              aria-expanded={confirming === 'delete'}
              className={`${form.quiet} ${styles.delete}`}
              onClick={() => setConfirming('delete')}
            >
              Delete this company
            </button>
            {confirming === 'delete' && (
              <Confirm
                text="This can’t be undone. The notes go too, and its pitch page stops working."
                yes={`Yes, delete ${deal.company}`}
                no="Keep it"
                disabled={busy}
                onYes={() => run({ action: 'delete', id: deal.id, updatedAt: deal.updatedAt })}
                onNo={() => setConfirming(null)}
              />
            )}
          </section>
        </>
      )}
    </form>
  )
}

function DealItem({
  deal,
  deals,
  today,
  send,
  reload,
  open,
  onToggle,
  saved,
  onSaved,
  onDirty,
}: {
  deal: DealWithViews
  deals: DealWithViews[]
  today: string
  send: SendAction
  reload: () => Promise<string | null>
  open: boolean
  onToggle: () => void
  saved: boolean
  onSaved: () => void
  onDirty: (dirty: boolean) => void
}) {
  const warning = soldOutNote(deal, deals)
  const late = dealsDue([deal], today).length > 0
  const offer = packageById(deal.packageId)
  return (
    <li data-testid={`deal-${deal.id}`}>
      <div className={list.head}>
        <div className={list.who}>
          <h3 className={list.name}>{deal.company}</h3>
          <p className={list.when}>
            {prizeBySlug(deal.prize)?.name}, {offer?.name.toLowerCase()},{' '}
            {formatUSD(offer?.priceUSD ?? 0)}. {DEAL_STAGE_LABELS[deal.stage]}.
            {deal.pitchToken &&
              ` Pitch page read ${deal.views} ${deal.views === 1 ? 'time' : 'times'}.`}
          </p>
          {(deal.nextStep || deal.nextStepDate) && (
            <p className={late ? admin.warn : list.when}>
              Next: {deal.nextStep || 'follow up'}
              {deal.nextStepDate && `, ${formatRenewalDate(Date.parse(deal.nextStepDate) / 1000)}`}
              {late && ' (due)'}
            </p>
          )}
          {warning && <p className={admin.warn}>{warning}</p>}
        </div>
        <button type="button" aria-expanded={open} className={form.small} onClick={onToggle}>
          {open ? 'Close' : 'Open'}
        </button>
      </div>
      {open && (
        <DealEditor
          deal={deal}
          deals={deals}
          send={send}
          reload={reload}
          saved={saved}
          onSaved={onSaved}
          onDirty={onDirty}
          onDone={onToggle}
        />
      )}
    </li>
  )
}

function ImportProspects({ send, onDone }: { send: SendAction; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const read = async (file: File) => {
    setBusy(true)
    setError(null)
    let problem: string | null
    try {
      const prospects: unknown = JSON.parse(await file.text())
      problem = await send({ action: 'import', prospects })
    } catch {
      problem = 'That file is not valid JSON.'
    }
    setBusy(false)
    if (problem) setError(problem)
    else onDone()
  }

  return (
    <section className={admin.section}>
      <h2 className={admin.heading}>Import a list</h2>
      <p className={admin.note}>
        New companies are added, and ones already here are left alone. Research goes into private
        notes.
      </p>
      <label className={`${form.upload} ${styles.upload}`}>
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            read(file)
            // Otherwise choosing the same file again, once it is fixed, does nothing.
            event.target.value = ''
          }}
        />
        {busy ? <span role="status">Adding them…</span> : <u>Choose a JSON file</u>}
      </label>
      {error && (
        <p role="alert" className={`${form.notice} ${styles.after}`} data-tone="bad">
          {error}
        </p>
      )}
    </section>
  )
}

/** The pipeline itself, separate from loading so it can be tested with fixed data. */
export function SponsorPipelineView({
  deals,
  today,
  send,
  reload,
  notice,
}: {
  deals: DealWithViews[]
  today: string
  send: SendAction
  /** Fetches the saved deals again. Resolves like `send`. */
  reload: () => Promise<string | null>
  notice?: string | null
}) {
  const [stage, setStage] = useState<DealStage | 'open'>('open')
  const [panel, setPanel] = useState<'add' | 'import' | null>(null)
  // Kept here because a save remounts the row with its new version.
  const [openId, setOpenId] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  // Only one form is open at a time, so one flag covers it.
  const unsaved = useRef(false)
  const onDirty = useCallback((dirty: boolean) => {
    unsaved.current = dirty
  }, [])
  const mayLeave = () => !unsaved.current || window.confirm('Discard your unsaved changes?')
  const show = (next: { panel?: 'add' | 'import'; id?: string }) => {
    if (!mayLeave()) return
    setSavedId(null)
    setPanel(next.panel ?? null)
    setOpenId(next.id ?? null)
  }
  const loadLatest = async () => {
    const problem = await reload()
    // The reloaded form holds someone else's save, not this operator's.
    if (problem === null) setSavedId(null)
    return problem
  }
  const totals = stageSummary(deals)
  const signed = totals.find((total) => total.stage === 'won')!
  const due = dealsDue(deals, today)
  const dueIds = new Set(due.map((deal) => deal.id))
  // The open one stays in view, or saving a new stage would make it vanish mid-edit.
  const inView = deals.filter(
    (deal) =>
      deal.id === openId ||
      (stage === 'open' ? deal.stage !== 'won' && deal.stage !== 'lost' : deal.stage === stage)
  )
  const order = (deal: DealWithViews) =>
    dueIds.has(deal.id) ? -1 : DEAL_STAGES.length - DEAL_STAGES.indexOf(deal.stage)
  const rows = [...inView].sort((a, b) => order(a) - order(b) || a.company.localeCompare(b.company))

  return (
    <>
      <div className={admin.bar}>
        <dl className={`${admin.figures} ${styles.signed}`}>
          <div>
            <dt>Signed sponsorships</dt>
            <dd className={admin.figure} data-testid="signed">
              {formatUSD(signed.usd)}
            </dd>
            <dd>
              From {signed.count} {signed.count === 1 ? 'company' : 'companies'}.{' '}
              {due.length > 0
                ? `${due.length} ${due.length === 1 ? 'follow-up is' : 'follow-ups are'} due.`
                : 'No follow-ups are due.'}
            </dd>
          </div>
        </dl>
        <div className={styles.row}>
          <button
            type="button"
            className={home.button}
            aria-expanded={panel === 'add'}
            onClick={() => show(panel === 'add' ? {} : { panel: 'add' })}
          >
            Add a company
          </button>
          <button
            type="button"
            className={home.ghost}
            aria-expanded={panel === 'import'}
            onClick={() => show(panel === 'import' ? {} : { panel: 'import' })}
          >
            Import a list
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className={`${form.notice} ${styles.notice}`}>
          {notice}
        </p>
      )}
      {panel === 'add' && (
        <section className={admin.section}>
          <h2 className={admin.heading}>Add a company</h2>
          <DealEditor
            deal={null}
            deals={deals}
            send={send}
            reload={loadLatest}
            saved={false}
            onSaved={() => onDirty(false)}
            onDirty={onDirty}
            onDone={() => show({})}
          />
        </section>
      )}
      {panel === 'import' && <ImportProspects send={send} onDone={() => setPanel(null)} />}

      <section className={admin.section}>
        <h2 className={admin.heading}>Companies</h2>
        <div className={styles.stages} role="group" aria-label="Stage">
          {(['open', ...DEAL_STAGES] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={stage === value}
              onClick={() => {
                if (!mayLeave()) return
                setOpenId(null)
                setStage(value)
              }}
              className={form.small}
            >
              {value === 'open'
                ? 'All open'
                : `${DEAL_STAGE_LABELS[value]} ${
                    totals.find((total) => total.stage === value)?.count ?? 0
                  }`}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className={admin.after}>
            {deals.length === 0
              ? 'No companies yet. Add one, or import a list.'
              : 'Nobody at this stage.'}
          </p>
        ) : (
          <ul className={list.list}>
            {rows.map((deal) => (
              <DealItem
                // Reload the form after a save elsewhere, so it never shows old text.
                key={`${deal.id}-${deal.updatedAt}`}
                deal={deal}
                deals={deals}
                today={today}
                send={send}
                reload={loadLatest}
                open={openId === deal.id}
                onToggle={() => show(openId === deal.id ? {} : { id: deal.id })}
                saved={savedId === deal.id}
                onSaved={() => setSavedId(deal.id)}
                onDirty={onDirty}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export default function SponsorPipeline() {
  const { getAccessToken } = usePrivyAccount()
  const [deals, setDeals] = useState<DealWithViews[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const request = useCallback(
    async (body?: Record<string, unknown>): Promise<string | null> => {
      try {
        const token = await getAccessToken().catch(() => null)
        const res = await fetch('/api/operator/sponsors', {
          method: body ? 'POST' : 'GET',
          credentials: 'include',
          headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        })
        const data = await res.json()
        if (!res.ok) return data?.error || `Request failed (${res.status})`
        setDeals(data.deals)
        setNotice(
          body?.action === 'import'
            ? [
                `Added ${data.added}. Already here: ${data.skipped}.`,
                ...(data.errors as string[]),
              ].join('\n')
            : null
        )
        return null
      } catch {
        return 'Could not reach the server. Try again.'
      }
    },
    [getAccessToken]
  )

  const load = useCallback(async () => {
    setError(null)
    setError(await request())
  }, [request])

  useEffect(() => {
    load()
    // Load once. `getAccessToken` can change identity between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (error) {
    return (
      <div className={admin.message} role="alert">
        <h2 className={home.title}>The sponsors didn’t load</h2>
        <p className={admin.note}>{error}</p>
        <button type="button" className={home.ghost} onClick={load}>
          Try again
        </button>
      </div>
    )
  }
  if (!deals) {
    return (
      <p className={admin.message} role="status">
        Loading the sponsors…
      </p>
    )
  }
  return (
    <SponsorPipelineView
      deals={deals}
      // The operator's own date, as YYYY-MM-DD.
      today={new Date().toLocaleDateString('en-CA')}
      send={request}
      reload={() => request()}
      notice={notice}
    />
  )
}
