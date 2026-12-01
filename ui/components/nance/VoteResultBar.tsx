const CHOICE_COLORS: Record<string, string> = {
  for: 'bg-emerald-500',
  yes: 'bg-emerald-500',
  approve: 'bg-emerald-500',
  against: 'bg-red-500',
  no: 'bg-red-500',
  deny: 'bg-red-500',
  abstain: 'bg-gray-500',
}

export default function VoteResultBar({
  choice,
  score,
  total,
}: {
  choice: string
  score: number
  total: number
}) {
  const pct = total > 0 ? (score / total) * 100 : 0
  const barColor = CHOICE_COLORS[choice.toLowerCase()] || 'bg-blue-500'

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-16 shrink-0 text-gray-400 font-RobotoMono truncate">{choice}</span>
      <div className="flex-1 min-w-0 h-2 bg-white/5 rounded-full overflow-hidden">
        <div
          className={`h-full ${barColor} rounded-full transition-all duration-300`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right text-gray-400 font-RobotoMono">
        {pct.toFixed(1)}%
      </span>
    </div>
  )
}
