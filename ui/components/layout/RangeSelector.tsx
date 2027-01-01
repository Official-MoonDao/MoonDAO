import Segmented from '../directory/Segmented'

const RANGES = [
  { label: '7 days', value: '7' },
  { label: '30 days', value: '30' },
  { label: '1 year', value: '365' },
]

export default function RangeSelector({
  range,
  setRange,
}: {
  range: number
  setRange: (days: number) => void
}) {
  return (
    <Segmented
      label="Time shown"
      options={RANGES}
      value={String(range)}
      onChange={(value) => setRange(Number(value))}
    />
  )
}
