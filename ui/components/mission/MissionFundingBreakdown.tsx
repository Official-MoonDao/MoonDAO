import type { getMissionMilestoneFunding } from '@/lib/mission/milestoneProgress'

const usd = (amount: number) => `$${Math.round(amount).toLocaleString('en-US')}`

export default function MissionFundingBreakdown({
  funding,
}: {
  funding: NonNullable<ReturnType<typeof getMissionMilestoneFunding>>
}) {
  const { heldEth, heldUsd, committedUsd, combinedUsd } = funding
  return (
    <dl className="space-y-1.5 text-sm text-gray-300 tabular-nums">
      <div className="flex flex-wrap justify-between gap-x-4">
        <dt>Held on-chain</dt>
        <dd>
          {heldEth == null
            ? 'Balance unavailable'
            : `${heldEth.toLocaleString('en-US', { maximumSignificantDigits: 6 })} ETH`}
          {heldUsd != null && ` (≈${usd(heldUsd)})`}
        </dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4">
        <dt>Off-chain commitments</dt>
        <dd>{usd(committedUsd)}</dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 border-t border-white/15 pt-2 text-base font-semibold text-white">
        <dt>Combined toward milestone</dt>
        <dd>{combinedUsd == null ? 'Estimate unavailable' : `≈${usd(combinedUsd)}`}</dd>
      </div>
    </dl>
  )
}
