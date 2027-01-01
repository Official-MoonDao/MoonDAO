import styles from './Mission.module.css'

/** How far a mission is towards its goal. */
export default function MissionFundingProgressBar({
  fundingGoal,
  volume,
  compact = false,
  progressOverride,
  caption,
}: {
  /** In wei. */
  fundingGoal: number
  /** In ETH. */
  volume: number
  /** Only the share under the bar, without the words after it. */
  compact?: boolean
  /** When set, bar % uses this value (e.g. milestone-relative progress) instead of volume/goal */
  progressOverride?: number
  caption?: string
}) {
  const rawProgress =
    progressOverride !== undefined
      ? progressOverride
      : volume && fundingGoal
      ? (volume / (fundingGoal / 1e18)) * 100
      : 0
  const progress = Number.isFinite(rawProgress) ? Math.min(100, Math.max(0, rawProgress)) : 0
  const label = `${progress > 0 && progress < 1 ? progress.toFixed(2) : Math.floor(progress)}%`

  return (
    <div data-testid="funding-progress">
      <div
        className={styles.bar}
        role="progressbar"
        aria-label="Raised so far"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(progress)}
        aria-valuetext={label}
      >
        <div className={styles.barFill} style={{ width: `${progress}%` }} />
      </div>
      <p className={styles.barNote}>
        <span>
          <strong>{label}</strong>
          {!compact && ' of the goal'}
        </span>
        {caption && <span>{caption}</span>}
      </p>
    </div>
  )
}
