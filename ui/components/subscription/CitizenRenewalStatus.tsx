import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import {
  citizenshipRenewalLabel,
  isCitizenshipRenewalUrgent,
} from '@/lib/citizen/citizenSubscription'
import { useRenewalAlertDays } from '@/lib/citizen/useRenewalAlertDays'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { SubscriptionModal } from './SubscriptionModal'

type CitizenRenewalStatusViewProps = {
  expiresAt: number
  onRenew: () => void
  className?: string
  nowMs?: number
  alertDays?: number
}

/**
 * Expiration date plus a Renew button. Within `alertDays` the button turns into
 * a red alert. The owner's profile page always shows it.
 */
export function CitizenRenewalStatusView({
  expiresAt,
  onRenew,
  className,
  nowMs,
  alertDays,
}: CitizenRenewalStatusViewProps) {
  const urgent = isCitizenshipRenewalUrgent(expiresAt, nowMs, alertDays)
  const label = citizenshipRenewalLabel(expiresAt, nowMs, alertDays)

  return (
    <div
      data-testid="citizen-renewal-status"
      data-urgent={urgent ? 'true' : 'false'}
      className={`inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border pl-3 pr-1.5 py-1 ${
        urgent ? 'border-red-400/50 bg-red-500/15' : 'border-white/10 bg-white/5'
      } ${className ?? ''}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {urgent && (
          <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0 text-red-300" aria-hidden />
        )}
        <span
          data-testid="citizen-renewal-date"
          className={`min-w-0 text-sm leading-tight ${
            urgent ? 'font-medium text-red-100' : 'text-white/70'
          }`}
        >
          {label}
        </span>
      </div>
      <button
        type="button"
        data-testid="citizen-renew-button"
        onClick={onRenew}
        className={`flex-shrink-0 rounded-lg px-3 py-1 text-sm font-semibold transition-colors ${
          urgent
            ? 'bg-red-600 text-white shadow-lg shadow-red-900/40 hover:bg-red-500'
            : 'border border-white/10 bg-white/10 text-white hover:bg-white/15'
        }`}
      >
        Extend Citizenship
      </button>
    </div>
  )
}

/**
 * Dashboard control for renewing citizenship before it lapses. Hidden until the
 * last 30 days, or the last 7 of a free month. Opens the same
 * extend-subscription dialog the expired flow uses.
 */
export default function CitizenRenewalStatus({ className }: { className?: string }) {
  const { citizen, subscriptionExpiresAt } = useContext(CitizenContext)
  const [open, setOpen] = useState(false)

  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[chainSlug],
    chain: DEFAULT_CHAIN_V5,
    abi: CitizenABI as any,
  })

  const tokenId = citizen?.metadata?.id ?? citizen?.id
  useReopenRenewalAfterOnramp(
    { type: 'citizen', tokenId, enabled: typeof subscriptionExpiresAt === 'number' },
    () => setOpen(true)
  )
  const alertDays = useRenewalAlertDays(tokenId, subscriptionExpiresAt)
  if (typeof subscriptionExpiresAt !== 'number') return null
  if (tokenId === undefined || tokenId === null || tokenId === '') return null

  return (
    <>
      {alertDays !== undefined &&
        isCitizenshipRenewalUrgent(subscriptionExpiresAt, undefined, alertDays) && (
          <CitizenRenewalStatusView
            expiresAt={subscriptionExpiresAt}
            alertDays={alertDays}
            onRenew={() => setOpen(true)}
            className={className}
          />
        )}
      {open && (
        <SubscriptionModal
          selectedChain={DEFAULT_CHAIN_V5}
          setEnabled={setOpen}
          nft={citizen}
          subscriptionContract={citizenContract}
          validPass
          expiresAt={subscriptionExpiresAt}
          type="citizen"
        />
      )}
    </>
  )
}
