const START = '2026-10-01'
const END = '2027-03-31'
const DAY_MS = 86_400_000

function shift(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

function isDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    shift(value, 0) === value
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

type Close = { usd: number } | { issue: string }

function checkClose(row: Record<string, unknown>): Close {
  if (row.source !== 'official-daily-close' || row.operatorVerified !== true)
    return { issue: 'not a verified official close' }
  if (row.safesComplete !== true) return { issue: 'incomplete Safe coverage' }
  if (row.pricesComplete !== true) return { issue: 'incomplete prices' }
  const usd = row.aumUsd
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd < 0)
    return { issue: 'invalid USD value' }
  return { usd }
}

/** Evaluate operator attestations only. Never infer a close from a chart or live balance. */
export function evaluateMdp271(input: unknown) {
  if (!isRecord(input) || !Array.isArray(input.closes))
    throw new Error('Expected an export with asOf and a closes array')
  const { asOf } = input
  if (!isDate(asOf) || asOf < START || asOf > END)
    throw new Error(`Expected asOf between ${START} and ${END} (YYYY-MM-DD)`)

  const closes = new Map<string, Close>()
  for (const row of input.closes) {
    if (!isRecord(row) || !isDate(row.date))
      throw new Error('Every close needs a valid YYYY-MM-DD date')
    if (row.date < START || row.date > asOf) continue
    closes.set(row.date, closes.has(row.date) ? { issue: 'duplicate date' } : checkClose(row))
  }

  const issues: { date: string; reason: string }[] = []
  let verifiedRun = 0
  let possibleRun = 0
  let earlierTriggerPossible = false
  let triggerDate: string | null = null
  for (let date = START; date <= asOf; date = shift(date, 1)) {
    const close = closes.get(date)
    if (!close || 'issue' in close) {
      issues.push({ date, reason: close?.issue ?? 'missing close' })
      verifiedRun = 0
      possibleRun++
    } else if (close.usd < 300_000) {
      verifiedRun++
      possibleRun++
    } else {
      verifiedRun = possibleRun = 0
    }
    // A rebound or later data gap cannot revoke an observed trigger.
    if (!triggerDate && verifiedRun === 7) triggerDate = date
    if (!triggerDate && possibleRun >= 7) earlierTriggerPossible = true
  }

  return {
    asOf,
    status: triggerDate ? 'triggered' : issues.length ? 'unknown' : 'not_triggered_as_of',
    firstVerifiedStreak: triggerDate
      ? {
          startDate: shift(triggerDate, -6),
          triggerDate,
          senateDueBy: shift(triggerDate, 30),
          earlierTriggerPossible,
        }
      : null,
    reviewRequired: issues.length > 0 || triggerDate !== null,
    issues,
  }
}
