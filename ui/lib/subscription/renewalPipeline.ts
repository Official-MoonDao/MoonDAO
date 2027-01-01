/**
 * Who is due to renew, what each renewal is worth to the treasury, and what to
 * say to them. No network calls, so every rule here is unit tested.
 */

export type MembershipKind = 'team' | 'citizen'

export const DAY_SECONDS = 24 * 60 * 60
/** A renewal starts counting as "coming up" this many days ahead. */
export const UPCOMING_DAYS = 90
export const DUE_DAYS = 30
/** Matches the grace period in `renewalReport.ts`. */
export const GRACE_DAYS = 30

export const RENEWAL_PIPELINE_STAGES = ['due', 'grace', 'upcoming', 'lapsed', 'active'] as const
export type RenewalPipelineStage = (typeof RENEWAL_PIPELINE_STAGES)[number]

export const STAGE_LABELS: Record<RenewalPipelineStage, string> = {
  due: 'Due within 30 days',
  grace: 'Expired within 30 days',
  upcoming: 'Due in 31–90 days',
  lapsed: 'Expired over 30 days ago',
  active: 'Not due yet',
}

export type MembershipTerm = {
  kind: MembershipKind
  tokenId: string
  name: string
  /** Unix seconds, or null when the chain read failed. */
  expiresAt: number | null
  /** What the treasury receives for one more year, or null when unread. */
  yearEth: number | null
  /** In a free month, so a renewal would be this member's first payment. */
  freeMonth?: boolean
  /** Hidden profile. Its name is never posted. Operators see it unless the profile is off-chain. */
  isPrivate?: boolean
}

export type PipelineRow = MembershipTerm & {
  expiresAt: number
  stage: RenewalPipelineStage
  /** Whole days until expiry. Negative once expired. */
  daysLeft: number
}

export type StageTotal = {
  stage: RenewalPipelineStage
  count: number
  /** Members who would pay. Whitelisted members renew free. */
  payingCount: number
  eth: number
}

export type RenewalPipeline = {
  rows: PipelineRow[]
  totals: StageTotal[]
  /** Memberships left out because their expiry could not be read. */
  unreadCount: number
  /** Memberships left out because they were canceled and have no end date. */
  noTermCount: number
  /** Memberships counted at zero because their price could not be read. */
  unpricedCount: number
}

export function daysUntil(expiresAt: number, nowSec: number): number {
  const days = (expiresAt - nowSec) / DAY_SECONDS
  // Any time left today still counts as a day; any time past is already expired.
  return days > 0 ? Math.ceil(days) : Math.floor(days)
}

export function renewalStage(expiresAt: number, nowSec: number): RenewalPipelineStage {
  const left = expiresAt - nowSec
  if (left > UPCOMING_DAYS * DAY_SECONDS) return 'active'
  if (left > DUE_DAYS * DAY_SECONDS) return 'upcoming'
  if (left > 0) return 'due'
  if (left >= -GRACE_DAYS * DAY_SECONDS) return 'grace'
  return 'lapsed'
}

export function buildRenewalPipeline(terms: MembershipTerm[], nowSec: number): RenewalPipeline {
  const rows: PipelineRow[] = []
  let unreadCount = 0
  let noTermCount = 0
  for (const term of terms) {
    if (term.expiresAt == null || !Number.isFinite(term.expiresAt)) {
      unreadCount += 1
      continue
    }
    if (term.expiresAt <= 0) {
      noTermCount += 1
      continue
    }
    rows.push({
      ...term,
      expiresAt: term.expiresAt,
      stage: renewalStage(term.expiresAt, nowSec),
      daysLeft: daysUntil(term.expiresAt, nowSec),
    })
  }

  const order = (stage: RenewalPipelineStage) => RENEWAL_PIPELINE_STAGES.indexOf(stage)
  rows.sort((a, b) => {
    if (a.stage !== b.stage) return order(a.stage) - order(b.stage)
    // Expired members: most recent first, since they are the likeliest to return.
    const newestFirst = a.stage === 'grace' || a.stage === 'lapsed'
    const byDate = newestFirst ? b.expiresAt - a.expiresAt : a.expiresAt - b.expiresAt
    return byDate || Number(a.tokenId) - Number(b.tokenId)
  })

  const totals = RENEWAL_PIPELINE_STAGES.map((stage) => {
    const inStage = rows.filter((row) => row.stage === stage)
    return {
      stage,
      count: inStage.length,
      payingCount: inStage.filter((row) => (row.yearEth ?? 0) > 0).length,
      eth: inStage.reduce((sum, row) => sum + (row.yearEth ?? 0), 0),
    }
  })

  return {
    rows,
    totals,
    unreadCount,
    noTermCount,
    unpricedCount: rows.filter((row) => row.yearEth == null).length,
  }
}

export type ExpiryCluster = { date: string; count: number; eth: number }

/** UTC days on which several renewals fall due at once, soonest first. */
export function expiryClusters(rows: PipelineRow[], minimum = 3): ExpiryCluster[] {
  const byDate = new Map<string, ExpiryCluster>()
  for (const row of rows) {
    if (row.stage !== 'due' && row.stage !== 'upcoming') continue
    const date = new Date(row.expiresAt * 1000).toISOString().slice(0, 10)
    const cluster = byDate.get(date) ?? { date, count: 0, eth: 0 }
    cluster.count += 1
    cluster.eth += row.yearEth ?? 0
    byDate.set(date, cluster)
  }
  return [...byDate.values()]
    .filter((cluster) => cluster.count >= minimum)
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function renewalPath(kind: MembershipKind, tokenId: string): string {
  return `/renew/${kind}/${tokenId}`
}

export function parseMembershipKind(value: unknown): MembershipKind | null {
  return value === 'team' || value === 'citizen' ? value : null
}

/** Token id 0 is a real Team, so an empty string is the only "missing" value. */
export function parseTokenId(value: unknown): string | null {
  return typeof value === 'string' && /^(0|[1-9]\d{0,8})$/.test(value) ? value : null
}

export function formatRenewalDate(expiresAt: number): string {
  return new Date(expiresAt * 1000).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** "expires in 12 days", "expires tomorrow", "expired 3 days ago". */
export function expiryPhrase(daysLeft: number): string {
  if (daysLeft === 1) return 'expires within a day'
  if (daysLeft > 1) return `expires in ${daysLeft} days`
  const ago = Math.abs(daysLeft)
  return ago <= 1 ? 'expired in the last day' : `expired ${ago} days ago`
}

/**
 * A message for an operator to review, personalize and send themselves.
 * Nothing in the app sends it.
 */
export function outreachDraft(
  row: Pick<PipelineRow, 'kind' | 'name' | 'daysLeft' | 'expiresAt' | 'freeMonth'>,
  renewUrl: string
): string {
  const date = formatRenewalDate(row.expiresAt)
  const name = row.name.trim()
  const expired = row.daysLeft <= 0
  if (row.kind === 'team') {
    const team = name || 'your team'
    return [
      `Hi${name ? ` ${name} team` : ''},`,
      expired
        ? `${team}'s MoonDAO Team membership expired on ${date}. Your profile and listings can come back as soon as it is extended.`
        : `${team}'s MoonDAO Team membership runs through ${date}. Extending it keeps your profile, job posts and marketplace listings live.`,
      `Anyone on your team can extend it on this page. Your Safe's signers don't need to approve anything: ${renewUrl}`,
      `What would make the next year more useful to you? Happy to talk it through.`,
    ].join('\n\n')
  }
  return [
    `Hi${name ? ` ${name}` : ''},`,
    row.freeMonth
      ? expired
        ? `Your free month at MoonDAO ended on ${date}.`
        : `Your free month at MoonDAO runs through ${date}.`
      : expired
      ? `Your MoonDAO Citizenship expired on ${date}, and we'd love to have you back.`
      : `Your MoonDAO Citizenship runs through ${date}.`,
    `You can extend it here: ${renewUrl}`,
    `If something kept you from getting more out of it, I'd like to hear what.`,
  ].join('\n\n')
}

const DIGEST_MAX_LINES = 20
const DISCORD_MAX_CHARS = 1900

/** Weekly operator note on Team renewals, or null when there is nothing to do. */
export function teamRenewalDigest(
  pipeline: RenewalPipeline,
  origin: string,
  ethUsd: number | null
): string | null {
  const rows = pipeline.rows.filter(
    (row) =>
      row.kind === 'team' && (row.stage === 'grace' || row.daysLeft <= 60) && row.stage !== 'lapsed'
  )
  if (rows.length === 0 && pipeline.unreadCount === 0) return null
  const eth = rows.reduce((sum, row) => sum + (row.yearEth ?? 0), 0)
  const worth = `${trimEth(eth)} ETH${
    ethUsd ? ` (about $${Math.round(eth * ethUsd).toLocaleString('en-US')})` : ''
  }`
  const head = `**Team renewals:** ${rows.length} due within 60 days or just expired, worth ${worth} a year.`
  const foot = [
    pipeline.unreadCount > 0
      ? `${pipeline.unreadCount} could not be read from the chain and are not included.`
      : '',
    `Drafts and links: ${origin}/admin/renewals`,
  ].filter(Boolean)

  const lines: string[] = []
  const budget = DISCORD_MAX_CHARS - head.length - foot.join('\n').length - 60
  let used = 0
  for (const row of rows) {
    // Team names come from a public table, so drop anything Discord would format.
    const name =
      (row.isPrivate ? '' : row.name)
        .replace(/[*_`~|<>[\]()\\@#]/g, '')
        .replace(/:\/\//g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60) || `Team ${row.tokenId}`
    const line = `• ${name}: ${expiryPhrase(row.daysLeft)}`
    if (lines.length >= DIGEST_MAX_LINES || used + line.length + 1 > budget) break
    lines.push(line)
    used += line.length + 1
  }
  if (lines.length < rows.length) lines.push(`…and ${rows.length - lines.length} more`)
  return [head, ...lines, ...foot].join('\n')
}

/** 0.36 rather than 0.3600, and never exponent notation. */
export function trimEth(eth: number): string {
  if (!Number.isFinite(eth) || eth <= 0) return '0'
  return eth.toFixed(4).replace(/\.?0+$/, '')
}
