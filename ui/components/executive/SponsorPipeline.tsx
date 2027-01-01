import { SPONSORED_PRIZES, SPONSOR_PACKAGES, formatUSD } from 'const/prizeSponsorship'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import { LoadingSpinner } from '@/components/layout/LoadingSpinner'

const PANEL = 'rounded-xl border border-white/10 bg-black/20 p-5'
const FIELD =
  'mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white placeholder:text-gray-500'
const PRIMARY =
  'rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#070b34] hover:bg-slate-200 disabled:opacity-50'
const SECONDARY =
  'rounded-lg border border-white/20 px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50'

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
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        className={SECONDARY}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setState('Copied'),
            () => setState('Could not copy')
          )
        }
      >
        {label}
      </button>
      <span role="status" className="text-sm text-gray-300">
        {state}
      </span>
    </span>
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
  const [form, setForm] = useState<DealInput>(deal ?? NEW_DEAL)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Stays set until the latest version loads, whatever the form says meanwhile.
  const [stale, setStale] = useState(false)
  const [confirming, setConfirming] = useState<'delete' | 'unshare' | null>(null)
  const status = useRef<HTMLSpanElement>(null)

  const set = (key: keyof DealInput) => (event: { target: { value: string } }) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }))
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
    (key) => form[key] !== (deal ?? NEW_DEAL)[key]
  )
  // The row already shows this for the saved deal. Here it covers what is being typed.
  const spots = dirty ? soldOutNote({ ...form, id: deal?.id }, deals) : null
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

  const input = (key: 'company' | 'website' | 'contact' | 'nextStep', label: string) => (
    <label className="block text-sm text-gray-300">
      {label}
      <input
        className={FIELD}
        value={form[key]}
        maxLength={DEAL_LIMITS[key]}
        onChange={set(key)}
        data-testid={`deal-${key}`}
      />
    </label>
  )

  return (
    <form
      className="mt-4 space-y-4 border-t border-white/10 pt-4"
      onSubmit={async (event) => {
        event.preventDefault()
        const ok = await run({
          action: 'save',
          deal: form,
          ...(deal ? { id: deal.id, updatedAt: deal.updatedAt } : {}),
        })
        if (ok && !deal) onDone()
      }}
    >
      <fieldset disabled={busy} className="m-0 min-w-0 space-y-4 border-0 p-0">
        <div className="grid gap-4 md:grid-cols-2">
          {input('company', 'Company')}
          {input('website', 'Website')}
          <label className="block text-sm text-gray-300">
            Prize
            <select className={FIELD} value={form.prize} onChange={set('prize')}>
              {SPONSORED_PRIZES.map((prize) => (
                <option key={prize.slug} value={prize.slug} className="bg-[#070b34]">
                  {prize.name}
                  {prize.status === 'preparing' ? ' (in preparation)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-300">
            Sponsorship
            <select className={FIELD} value={form.packageId} onChange={set('packageId')}>
              {SPONSOR_PACKAGES.map((item) => (
                <option key={item.id} value={item.id} className="bg-[#070b34]">
                  {item.name}, {formatUSD(item.priceUSD)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-300">
            Stage
            <select
              className={FIELD}
              value={form.stage}
              onChange={set('stage')}
              data-testid="deal-stage"
            >
              {DEAL_STAGES.map((stage) => (
                <option key={stage} value={stage} className="bg-[#070b34]">
                  {DEAL_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          </label>
          {input('contact', 'Contact')}
          {input('nextStep', 'Next step')}
          <label className="block text-sm text-gray-300">
            Next step date
            <input
              type="date"
              className={FIELD}
              value={form.nextStepDate}
              onChange={set('nextStepDate')}
            />
          </label>
        </div>
        <label className="block text-sm text-gray-300">
          Pitch. {form.company || 'The company'} sees this on its page.
          <textarea
            className={FIELD}
            rows={4}
            value={form.pitch}
            maxLength={DEAL_LIMITS.pitch}
            onChange={set('pitch')}
            placeholder="Why this prize fits them, in two or three sentences."
            data-testid="deal-pitch"
          />
        </label>
        <label className="block text-sm text-gray-300">
          Private notes. Only operators see these.
          <textarea
            className={FIELD}
            rows={7}
            value={form.notes}
            maxLength={DEAL_LIMITS.notes}
            onChange={set('notes')}
          />
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !dirty} className={PRIMARY}>
          Save
        </button>
        {!deal && (
          <button type="button" className={SECONDARY} onClick={onDone}>
            Cancel
          </button>
        )}
        <span ref={status} tabIndex={-1} role="status" className="text-sm text-gray-300">
          {busy ? 'Working…' : saved && !dirty ? 'Saved' : ''}
        </span>
      </div>
      {spots && (
        <p className="text-sm text-amber-200" data-testid="deal-spots">
          {spots}
        </p>
      )}
      {error && (
        <div role="alert" className="text-sm text-rose-300">
          <p>{error}</p>
          {stale && (
            <p className="mt-2">
              <button
                type="button"
                disabled={busy}
                className={SECONDARY}
                onClick={async () => {
                  setBusy(true)
                  const problem = await reload()
                  setBusy(false)
                  setError(problem)
                }}
              >
                Load the latest version
              </button>{' '}
              This replaces what you typed, so copy anything you want to keep first.
            </p>
          )}
        </div>
      )}

      {deal && (
        <div className="space-y-4 border-t border-white/10 pt-4">
          <div>
            <p className="font-semibold text-white">Pitch page</p>
            {url ? (
              <>
                <p className="mt-1 text-sm text-gray-300">
                  Live. Anyone with the link can open it.{' '}
                  {deal.views === 1 ? 'Read once.' : `Read ${deal.views} times.`}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <CopyButton text={url} label="Copy link" />
                  <a
                    href={`${pitchPath(deal.pitchToken!)}?internal=1`}
                    target="_blank"
                    rel="noreferrer"
                    className={SECONDARY}
                  >
                    Open without counting
                  </a>
                  {confirming === 'unshare' ? (
                    <button
                      type="button"
                      disabled={busy || dirty}
                      className={SECONDARY}
                      onClick={() => run({ action: 'unshare', id: deal.id })}
                    >
                      Yes, turn it off. The old link stops working.
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || dirty}
                      className={SECONDARY}
                      onClick={() => setConfirming('unshare')}
                    >
                      Turn off
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-gray-300">
                  {deal.pitch
                    ? 'Off. Turning it on makes a private link you can send.'
                    : 'Write and save a pitch, then you can turn on the page.'}
                </p>
                <button
                  type="button"
                  disabled={busy || dirty || !deal.pitch}
                  className={`mt-3 ${SECONDARY}`}
                  onClick={() => run({ action: 'share', id: deal.id, updatedAt: deal.updatedAt })}
                >
                  Turn on pitch page
                </button>
              </>
            )}
          </div>
          <div>
            <p className="font-semibold text-white">Email draft</p>
            <p
              className="mt-2 whitespace-pre-line break-words rounded-lg bg-black/40 p-3 text-sm leading-relaxed text-gray-200"
              data-testid="deal-email"
            >
              {sponsorEmailDraft(form, url)}
            </p>
            <div className="mt-3">
              <CopyButton
                text={sponsorEmailDraft(form, url)}
                label={dirty ? 'Save, then copy email' : 'Copy email'}
                disabled={dirty}
              />
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            className="text-sm text-rose-300 underline disabled:opacity-50"
            onClick={() =>
              confirming === 'delete'
                ? run({ action: 'delete', id: deal.id, updatedAt: deal.updatedAt })
                : setConfirming('delete')
            }
          >
            {confirming === 'delete'
              ? `Yes, delete ${deal.company}. This can’t be undone.`
              : 'Delete this company'}
          </button>
        </div>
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
  return (
    <li className="py-4" data-testid={`deal-${deal.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="break-words font-semibold text-white">{deal.company}</p>
          <p className="text-sm text-gray-300">
            {prizeBySlug(deal.prize)?.name}, {packageById(deal.packageId)?.name.toLowerCase()},{' '}
            {formatUSD(packageById(deal.packageId)?.priceUSD ?? 0)}. {DEAL_STAGE_LABELS[deal.stage]}
            .
            {deal.pitchToken &&
              ` Pitch page read ${deal.views} ${deal.views === 1 ? 'time' : 'times'}.`}
          </p>
          {(deal.nextStep || deal.nextStepDate) && (
            <p className={`text-sm ${late ? 'text-amber-200' : 'text-gray-300'}`}>
              Next: {deal.nextStep || 'follow up'}
              {deal.nextStepDate && `, ${deal.nextStepDate}`}
              {late && ' (due)'}
            </p>
          )}
          {warning && <p className="text-sm text-amber-200">{warning}</p>}
        </div>
        <button type="button" aria-expanded={open} className={SECONDARY} onClick={onToggle}>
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
  return (
    <div className={PANEL}>
      <label className="block text-sm text-gray-300">
        Prospect list (JSON). New companies are added. Ones already here are left alone, and
        research goes into private notes.
        <input
          type="file"
          accept="application/json,.json"
          className="mt-3 block text-sm text-white"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (!file) return
            // Otherwise choosing the same file again, once it is fixed, does nothing.
            event.target.value = ''
            setError(null)
            let prospects: unknown
            try {
              prospects = JSON.parse(await file.text())
            } catch {
              setError('That file is not valid JSON.')
              return
            }
            const problem = await send({ action: 'import', prospects })
            if (problem) setError(problem)
            else onDone()
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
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
  const inView = deals.filter((deal) =>
    stage === 'open' ? deal.stage !== 'won' && deal.stage !== 'lost' : deal.stage === stage
  )
  const order = (deal: DealWithViews) =>
    dueIds.has(deal.id) ? -1 : DEAL_STAGES.length - DEAL_STAGES.indexOf(deal.stage)
  const rows = [...inView].sort((a, b) => order(a) - order(b) || a.company.localeCompare(b.company))

  return (
    <div className="flex flex-col gap-6">
      <div className={`${PANEL} flex flex-wrap items-end justify-between gap-4`}>
        <div>
          <p className="text-sm text-gray-300">Signed sponsorships</p>
          <p className="mt-1 font-heading text-4xl font-semibold text-white" data-testid="signed">
            {formatUSD(signed.usd)}
          </p>
          <p className="mt-1 text-sm text-gray-300">
            From {signed.count} {signed.count === 1 ? 'company' : 'companies'}.{' '}
            {due.length > 0
              ? `${due.length} ${due.length === 1 ? 'follow-up is' : 'follow-ups are'} due.`
              : 'No follow-ups are due.'}
          </p>
        </div>
        <div className="flex gap-3">
          <button type="button" className={PRIMARY} onClick={() => show({ panel: 'add' })}>
            Add a company
          </button>
          <button type="button" className={SECONDARY} onClick={() => show({ panel: 'import' })}>
            Import a list
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className="whitespace-pre-line text-sm text-amber-100">
          {notice}
        </p>
      )}
      {panel === 'add' && (
        <div className={PANEL}>
          <h2 className="font-heading font-semibold text-white">Add a company</h2>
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
        </div>
      )}
      {panel === 'import' && <ImportProspects send={send} onDone={() => setPanel(null)} />}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Stage">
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
            className={`rounded-full px-4 py-1.5 text-sm ${
              stage === value
                ? 'bg-white font-semibold text-[#070b34]'
                : 'border border-white/20 text-white hover:bg-white/10'
            }`}
          >
            {value === 'open'
              ? 'All open'
              : `${DEAL_STAGE_LABELS[value]} ${
                  totals.find((total) => total.stage === value)?.count ?? 0
                }`}
          </button>
        ))}
      </div>

      <div className={PANEL}>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-300">
            {deals.length === 0
              ? 'No companies yet. Add one, or import a list.'
              : 'Nobody at this stage.'}
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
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
      </div>
    </div>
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
      <div className="rounded-xl border border-rose-400/30 bg-rose-900/20 p-5 text-rose-200">
        <p>{error}</p>
        <button type="button" onClick={load} className="mt-3 underline">
          Try again
        </button>
      </div>
    )
  }
  if (!deals) {
    return (
      <div className={`${PANEL} flex items-center justify-center gap-3 text-gray-300`}>
        <LoadingSpinner />
        <span className="text-sm">Loading sponsors…</span>
      </div>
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
