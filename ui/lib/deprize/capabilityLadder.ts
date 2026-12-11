import { deprizePrefixedHref, findDePrizeIdForGoal, resolveLiveDePrizeId } from './competitions'

export type DePrizeLadderKey = 'touchdown' | 'first-tracks' | 'ice' | 'night-shift'

/** Three states, each with exactly one producer — see getLadderForCompetition. */
export type DePrizeLadderStatus = 'live' | 'planned' | 'achieved'

/**
 * Git ref for GitHub blob links to docs/. `main` in production; the deployed
 * branch on previews (wired in next.config.js from VERCEL_GIT_COMMIT_REF).
 * A hardcoded `main` 404s whenever the docs only exist on a stacked branch.
 */
const DOCS_REF = process.env.NEXT_PUBLIC_DOCS_REF || 'main'

const SPEC = (file: string) =>
  `https://github.com/Official-MoonDao/MoonDAO/blob/${DOCS_REF}/docs/${file}`

/** Single public spec URL for the ladder page. Empty rung specHrefs must not 404. */
export const CAPABILITY_LADDER_SPEC_HREF = SPEC('DEPRIZE_CAPABILITY_LADDER.md')

export type CapabilityRung = {
  rung: number
  key: DePrizeLadderKey
  label: string
  bar: string
  /** Goal id of the market that satisfies this rung. Absent = not a market. NEVER a DePrize id. */
  sharedGoalId?: string
  /** Empty until the spec file exists on `main`. Empty = render as plain text, not a link. */
  specHref: string
  /** Only producer of `'achieved'`. Set by hand when a goal is retired with no successor. */
  statusOverride?: 'achieved'
}

export const CAPABILITY_LADDER: readonly CapabilityRung[] = [
  {
    rung: 0,
    key: 'touchdown',
    label: 'Touchdown',
    bar: 'Next upright working lunar landing',
    sharedGoalId: 'shared-next-landing',
    specHref: SPEC('DEPRIZE_TOUCHDOWN.md'),
  },
  {
    rung: 1,
    key: 'first-tracks',
    label: 'First Tracks',
    bar: 'First commercial rover egress and drive',
    sharedGoalId: 'shared-first-tracks',
    specHref: SPEC('DEPRIZE_FIRST_TRACKS.md'),
  },
  {
    rung: 2,
    key: 'ice',
    label: 'Water Ice',
    bar: '2027 in-situ surface water ice',
    sharedGoalId: 'shared-ice',
    specHref: SPEC('DEPRIZE_WATER_ICE.md'),
  },
  {
    rung: 3,
    key: 'night-shift',
    label: 'Night Shift',
    bar: 'Chamber proxy now · surface night 2028+',
    sharedGoalId: 'shared-night-shift',
    specHref: '',
  },
]

/**
 * Goal ids of the races that ship — the four rungs of the ladder.
 *
 * Deliberately chain-independent. "Which races are real" is a product decision,
 * and asking the registry instead answers a different question: Arbitrum has
 * none of the four bound today, so a chain-derived list would tell production
 * there are no races at all and quietly demote every one of them.
 */
export const LADDER_GOAL_IDS: readonly string[] = CAPABILITY_LADDER.flatMap(
  (rung) => (rung.sharedGoalId ? [rung.sharedGoalId] : [])
)

/** True for a race on the ladder, whether or not it has a market yet. */
export function isLadderGoal(sharedGoalId: string | undefined): boolean {
  return !!sharedGoalId && LADDER_GOAL_IDS.includes(sharedGoalId)
}

export type LadderRung = {
  rung: number
  key: DePrizeLadderKey
  label: string
  bar: string
  status: DePrizeLadderStatus
  /** Present only when status === 'live'. */
  deprizeId?: number
  /** Chain-prefixed prize path when live; specHref when non-empty; otherwise undefined → render as text. */
  href?: string
  current: boolean
}

export type LadderForCompetition = {
  rungs: LadderRung[]
  currentKey: DePrizeLadderKey | undefined
}

export function getLadderForCompetition(
  chainSlug: string,
  deprizeId: number | undefined,
  // Seam for the supersede test. Defaults to the real registry lookup.
  deps: { findDePrizeIdForGoal: typeof findDePrizeIdForGoal } = { findDePrizeIdForGoal }
): LadderForCompetition {
  const viewedLiveId = resolveLiveDePrizeId(chainSlug, deprizeId)
  const rungs: LadderRung[] = CAPABILITY_LADDER.map((entry) => {
    const liveId = entry.sharedGoalId
      ? deps.findDePrizeIdForGoal(chainSlug, entry.sharedGoalId)
      : undefined
    const status: DePrizeLadderStatus =
      entry.statusOverride ?? (liveId != null ? 'live' : 'planned')
    const href =
      liveId != null ? deprizePrefixedHref(chainSlug, liveId) : entry.specHref || undefined
    return {
      rung: entry.rung,
      key: entry.key,
      label: entry.label,
      bar: entry.bar,
      status,
      ...(status === 'live' && liveId != null ? { deprizeId: liveId } : {}),
      ...(href ? { href } : {}),
      current: liveId != null && viewedLiveId === liveId,
    }
  })
  return {
    rungs,
    currentKey: rungs.find((r) => r.current)?.key,
  }
}
