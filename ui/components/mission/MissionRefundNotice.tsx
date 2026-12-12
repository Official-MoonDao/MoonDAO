/** PayHook refundPeriod is a duration in milliseconds, not a redemption deadline. */
function refundWindowText(periodMs?: number) {
  if (periodMs == null || !Number.isSafeInteger(periodMs) || periodMs < 0) {
    return 'We couldn’t verify this mission’s refund settings.'
  }
  if (periodMs === 0) {
    return 'This mission has no on-chain refund window for a missed funding goal.'
  }
  const seconds = periodMs / 1000
  const [divisor, unit]: [number, string] =
    seconds % 86400 === 0
      ? [86400, 'day']
      : seconds % 3600 === 0
      ? [3600, 'hour']
      : seconds % 60 === 0
      ? [60, 'minute']
      : [1, 'second']
  const duration = seconds / divisor
  return `This mission has a ${duration}-${unit} refund window configured. If it opens after a missed goal, eligible contributors must redeem their tokens during that window.`
}

export default function MissionRefundNotice({
  refundPeriod,
  isOverviewMission,
}: {
  refundPeriod?: number
  isOverviewMission: boolean
}) {
  return (
    <p className="text-sm leading-relaxed text-gray-300">
      <strong className="text-white">Refunds: </strong>
      {refundWindowText(refundPeriod)}{' '}
      {isOverviewMission &&
        'The Overview Flight USD milestone is separate from the on-chain goal. '}
      Refunds are not automatic. This page cannot verify the refundable amount or fees. Check the
      terms or ask the team before contributing.
    </p>
  )
}
