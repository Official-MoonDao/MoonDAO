/** Running totals shown on the homepage. They only ever grow. */
export type HomeTotals = { projects: number; citizens: number; proposals: number }

/**
 * Read on 2026-12-26 from the Project table and the Citizen contract. Shown when
 * a live read fails, or off mainnet, where the tables hold test data.
 */
export const VERIFIED_TOTALS: HomeTotals = { projects: 100, citizens: 272, proposals: 281 }

/** Approved for projects and contributors since 2022. Worked out in fundingLedger.ts. */
export const MEMBER_APPROVED_USD = 1_600_000

// MDPs are numbered in order, so the latest number is how many there have been.
// Rows from here up are test entries, not proposals.
const FIRST_TEST_MDP = 900

export type ProjectRow = { id: number; MDP: number; active: number }

export function countProjectRows(
  rows: ProjectRow[],
  options: { fundedStatuses: number[]; isBlocked: (row: ProjectRow) => boolean }
): Pick<HomeTotals, 'projects' | 'proposals'> {
  const mdps = rows.map((row) => Number(row.MDP)).filter((mdp) => mdp > 0 && mdp < FIRST_TEST_MDP)
  return {
    projects: rows.filter(
      (row) => options.fundedStatuses.includes(Number(row.active)) && !options.isBlocked(row)
    ).length,
    proposals: Math.max(0, ...mdps),
  }
}

/** Live totals, never below the verified ones: a lower number means a partial read. */
export function mergeTotals(
  live: Partial<Record<keyof HomeTotals, number | null | undefined>>
): HomeTotals {
  const pick = (key: keyof HomeTotals) => Math.max(VERIFIED_TOTALS[key], live[key] ?? 0)
  return { projects: pick('projects'), citizens: pick('citizens'), proposals: pick('proposals') }
}
