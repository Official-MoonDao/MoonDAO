import { mooneySharePhrase } from 'const/joinPageContent'
import { FormEvent, useId, useState } from 'react'
import toast from 'react-hot-toast'
import {
  DISCOUNT_PRESETS,
  discountOfferLabel,
  type DiscountBps,
} from '@/lib/citizen/discountInvite'
import { FREE_MONTHS_OPEN } from '@/lib/citizen/inviteOffer'
import { TRIAL_DAY_PRESETS, trialOfferLabel, type TrialDays } from '@/lib/citizen/trialInvite'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useCitizenMooneyShare, usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import styles from './CitizenInvites.module.css'

type GeneratedLink = { token: string; url: string }
type Status = 'idle' | 'generating' | 'success' | 'error'

const plural = (n: number) => `${n} link${n === 1 ? '' : 's'}`

/** A whole number within limits. It can be cleared and retyped, and is corrected on the way out. */
function NumberField({
  label,
  value,
  max,
  fallback,
  onChange,
  disabled,
}: {
  label: string
  value: number
  max: number
  /** Used when the box is left empty. */
  fallback: number
  onChange: (value: number) => void
  disabled: boolean
}) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const read = (typed: string) => Math.max(1, Math.min(max, Math.round(Number(typed)) || fallback))

  return (
    <div>
      <label htmlFor={id} className={form.label}>
        {label} <span>(up to {max})</span>
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          onChange(read(e.target.value))
        }}
        onBlur={() => setText(String(value))}
        className={form.field}
        disabled={disabled}
      />
    </div>
  )
}

/** Makes one-time citizenship invite links and shows them to copy. */
export default function CitizenInvites() {
  const { getAccessToken } = usePrivyAccount()
  const id = useId()

  const [count, setCount] = useState(1)
  const [label, setLabel] = useState('')
  const [ttlDays, setTtlDays] = useState(30)
  const [discountBps, setDiscountBps] = useState<DiscountBps>(1000)
  const [trialDays, setTrialDays] = useState<TrialDays | null>(null)
  const [offerLabel, setOfferLabel] = useState<string | null>(null)
  const [createdDiscountBps, setCreatedDiscountBps] = useState<DiscountBps | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [links, setLinks] = useState<GeneratedLink[]>([])

  const isGenerating = status === 'generating'

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${what} copied.`, { style: toastStyle })
    } catch {
      toast.error('That could not be copied. Select it and copy it yourself.', {
        style: toastStyle,
      })
    }
  }

  const generate = async () => {
    setStatus('generating')
    try {
      const accessToken = await getAccessToken().catch(() => null)
      const res = await fetch('/api/operator/create-citizen-invite', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          count,
          ttlDays,
          discountBps: trialDays ? 1000 : discountBps,
          ...(trialDays ? { trialDays } : {}),
          label: label.trim() || undefined,
        }),
      })
      // A gateway timeout answers with a web page, not JSON.
      const json = await res.json().catch(() => null)
      if (!json || (!res.ok && res.status !== 207)) {
        throw new Error(json?.error || `The request failed (${res.status}). Try again.`)
      }
      setLinks(json.links || [])
      setOfferLabel(
        json.offerLabel ||
          (trialDays ? trialOfferLabel(trialDays) : discountOfferLabel(discountBps))
      )
      setCreatedDiscountBps(
        (json.discountBps as DiscountBps | undefined) ?? (trialDays ? 1000 : discountBps)
      )
      setStatus('success')
      const made = json.links?.length || 0
      if (res.status === 207) {
        toast.error(`Only ${made} of ${plural(count)} could be made. Generate the rest again.`, {
          style: toastStyle,
        })
      } else {
        toast.success(`${plural(made)} ready to copy.`, { style: toastStyle })
      }
    } catch (err: any) {
      console.error('Generate citizen invites failed:', err)
      setStatus('error')
      toast.error(err?.message || 'No links were made. Try again.', {
        style: toastStyle,
      })
    }
  }

  const yearEth = usePublicYearEth('citizen')
  const mooneyShare = useCitizenMooneyShare()
  const offer = trialDays
    ? `Each link gives one person a free ${trialDays}-day citizenship, fully sponsored. They approve MoonDAO's relayer once before minting so it can shorten the first year to the trial. Renewal after the trial is full price.`
    : discountBps === 1000
    ? 'Each link lets one person sign up and mint a free 1-year citizenship, fully sponsored. It does not buy MOONEY.'
    : `Each link takes ${discountBps / 10}% off the first year.${
        yearEth ? ` A full year is ${Number(yearEth.toFixed(5))} ETH.` : ''
      } The recipient pays the rest on Arbitrum.${
        mooneyShare ? ` ${mooneySharePhrase(mooneyShare)} of what they pay buys MOONEY.` : ''
      } Renewal is full price.`

  return (
    <div className={styles.columns}>
      <form
        className={form.form}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          if (!isGenerating) generate()
        }}
      >
        <div className={form.pair}>
          <div>
            <label htmlFor={`${id}-term`} className={form.label}>
              Length of citizenship
            </label>
            <select
              id={`${id}-term`}
              value={trialDays ?? ''}
              onChange={(e) =>
                setTrialDays(e.target.value ? (Number(e.target.value) as TrialDays) : null)
              }
              className={form.field}
              disabled={isGenerating}
            >
              <option value="">1 year</option>
              {(FREE_MONTHS_OPEN ? TRIAL_DAY_PRESETS : []).map((days) => (
                <option key={days} value={days}>
                  {trialOfferLabel(days)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-discount`} className={form.label}>
              Discount
            </label>
            <select
              id={`${id}-discount`}
              value={trialDays ? 1000 : discountBps}
              onChange={(e) => setDiscountBps(Number(e.target.value) as DiscountBps)}
              className={form.field}
              disabled={isGenerating || Boolean(trialDays)}
            >
              {[...DISCOUNT_PRESETS].reverse().map((bps) => (
                <option key={bps} value={bps}>
                  {discountOfferLabel(bps)}
                </option>
              ))}
            </select>
          </div>
          <NumberField
            label="How many links"
            value={count}
            max={50}
            fallback={1}
            onChange={setCount}
            disabled={isGenerating}
          />
          <NumberField
            label="Days they work"
            value={ttlDays}
            max={365}
            fallback={30}
            onChange={setTtlDays}
            disabled={isGenerating}
          />
        </div>
        <div>
          <label htmlFor={`${id}-label`} className={form.label}>
            Label <span>(optional)</span>
          </label>
          <input
            id={`${id}-label`}
            type="text"
            value={label}
            maxLength={120}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="ETHDenver booth"
            className={form.field}
            disabled={isGenerating}
          />
        </div>
        <p className={form.notice}>{offer} A link works once.</p>
        <button type="submit" className={`${home.button} ${styles.submit}`} disabled={isGenerating}>
          {isGenerating ? 'Making the links…' : `Make ${count === 1 ? 'the link' : plural(count)}`}
        </button>
      </form>

      {links.length > 0 && (
        <section aria-live="polite">
          <div className={styles.head}>
            <h2 className={styles.heading}>
              {plural(links.length)}
              {offerLabel ? `, ${offerLabel}` : ''}
            </h2>
            {links.length > 1 && (
              <button
                type="button"
                onClick={() => copy(links.map((l) => l.url).join('\n'), 'All the links')}
                className={form.small}
              >
                Copy all
              </button>
            )}
          </div>
          <p className={form.hint}>
            Copy {links.length === 1 ? 'it' : 'them'} before you leave or make more, as{' '}
            {links.length === 1 ? 'it is' : 'they are'} only shown here. Give each link to one
            person: once used, it can&apos;t be used again.
            {createdDiscountBps === null || createdDiscountBps === 1000
              ? ''
              : ' The discount is for the first year only.'}
          </p>
          <ul className={styles.links}>
            {links.map((l, i) => (
              <li key={l.token}>
                <span>{l.url}</span>
                <button
                  type="button"
                  onClick={() => copy(l.url, 'Link')}
                  className={form.small}
                  aria-label={`Copy link ${i + 1}`}
                >
                  Copy
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
