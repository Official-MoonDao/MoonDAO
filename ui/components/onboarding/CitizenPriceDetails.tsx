import { annualPaymentTerms, citizenVotingTerms } from 'const/joinPageContent'
import { ReactNode } from 'react'
import { formatEthAmount, type CitizenCheckout } from '@/lib/onboarding/useCitizenCheckout'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right tabular-nums text-white">{children}</dd>
    </div>
  )
}

type CitizenPriceDetailsProps = Pick<
  CitizenCheckout,
  'price' | 'chains' | 'chain' | 'selectChain'
> & {
  /** Used until the wallet's own price has loaded. */
  listedEth: number | null
  yearUsd: number | null
  locked: boolean
}

export default function CitizenPriceDetails({
  price,
  chains,
  chain,
  selectChain,
  listedEth,
  yearUsd,
  locked,
}: CitizenPriceDetailsProps) {
  const membershipEth = price.dueEth || listedEth || 0
  const feesEth = price.networkFeeEth + price.bridgeFeeEth

  if (price.freeMint) {
    return (
      <p>
        {price.trialDays
          ? `Your invite is a free ${price.trialDays}-day trial. Your wallet asks you to approve it once, which is also free. `
          : 'Your invite covers the membership and the network fee. '}
        {price.checkoutLive ? 'A free invite does not buy MOONEY. ' : ''}
        Nothing renews by itself.
        {price.trialDays && yearUsd
          ? ` Staying after that costs about $${Math.round(yearUsd)} a year.`
          : price.trialDays && listedEth
          ? ` Staying after that costs ${formatEthAmount(listedEth)} ETH a year.`
          : ''}
      </p>
    )
  }

  return (
    <>
      <dl>
        <Row label="12 months of citizenship">
          {price.discountPercent !== null && (
            <span className="mr-2 text-slate-500 line-through">
              {formatEthAmount(price.fullEth)} ETH
            </span>
          )}
          {membershipEth > 0 ? `${formatEthAmount(membershipEth)} ETH` : 'Checking'}
        </Row>
        <Row label="Network fee, about">
          {feesEth > 0 ? `${formatEthAmount(feesEth)} ETH` : 'Checking'}
        </Row>
      </dl>
      {chains.length > 1 && price.discountPercent === null && (
        <fieldset className="mt-3" disabled={locked}>
          <legend className="text-slate-400">Pay from</legend>
          <div className="mt-1.5 flex gap-2">
            {chains.map((option) => {
              const selected = option.id === chain?.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectChain(option)}
                  className={`min-h-[44px] flex-1 rounded-lg border px-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    selected
                      ? 'border-indigo-400 bg-indigo-400/15 text-white'
                      : 'border-white/15 text-slate-300 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {option.name?.replace(' One', '')}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <p className="mt-3 text-slate-400">
        {price.discountPercent !== null &&
          `Your invite takes ${price.discountPercent}% off the first year. Later years are full price. `}
        {annualPaymentTerms} {citizenVotingTerms(price.checkoutLive)}
      </p>
    </>
  )
}
