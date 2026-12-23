import { annualPaymentTerms, citizenVotingTerms } from 'const/joinPageContent'
import {
  FALLBACK_CITIZEN_YEAR_USD,
  FALLBACK_TEAM_YEAR_USD,
  formatYearlyUsd,
} from '@/lib/subscription/publicYearPrice'

type SignupPriceProps = {
  priceEth: number | null
  priceUsd: number
} & (
  | { kind: 'team' }
  | { kind: 'citizen'; hasInvite: boolean; isReferral?: boolean; includesMooney: boolean }
)

export default function SignupPrice(props: SignupPriceProps) {
  const { priceEth, priceUsd } = props
  const citizen = props.kind === 'citizen'
  const fallback = citizen ? FALLBACK_CITIZEN_YEAR_USD : FALLBACK_TEAM_YEAR_USD
  const eth = priceEth != null && priceEth > 0 ? `${Number(priceEth.toPrecision(6))} ETH` : null
  if (citizen && props.isReferral) {
    return (
      <aside className="rounded-xl border border-white/10 bg-slate-800/50 p-4 text-sm leading-relaxed text-slate-300">
        <p className="font-semibold text-white">Your first month is free</p>
        <p>
          You get a full membership for 30 days, with no payment. It does not renew on its own.
          Staying costs {formatYearlyUsd(priceUsd, fallback)}.
        </p>
      </aside>
    )
  }
  return (
    <aside className="rounded-xl border border-white/10 bg-slate-800/50 p-4 text-sm leading-relaxed text-slate-300">
      <p className="font-semibold text-white">
        Standard {citizen ? 'Citizen' : 'Team'} price:{' '}
        {eth && !priceUsd
          ? `${eth} / Year`
          : `${formatYearlyUsd(priceUsd, fallback)}${eth ? ` (${eth})` : ''}`}
      </p>
      {citizen && props.hasInvite && (
        <p>
          Check your first-year price at checkout. Verified discounts apply there. A fully sponsored
          invite does not buy MOONEY.
        </p>
      )}
      <p>{annualPaymentTerms}</p>
      {citizen && <p>{citizenVotingTerms(props.includesMooney)}</p>}
    </aside>
  )
}
