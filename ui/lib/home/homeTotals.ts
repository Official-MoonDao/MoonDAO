/** Running totals shown on the homepage. They only ever grow. */
export type HomeTotals = { projects: number; citizens: number }

/**
 * Read on 2026-12-26 from the Project table and the Citizen contract. Shown when
 * a live read fails, or off mainnet, where the tables hold test data.
 */
export const VERIFIED_TOTALS: HomeTotals = { projects: 100, citizens: 272 }

/** Approved for projects and contributors since 2022. Worked out in fundingLedger.ts. */
export const MEMBER_APPROVED_USD = 1_600_000

export type ProjectRow = { id: number; active: number }

export function countProjectRows(
  rows: ProjectRow[],
  options: { fundedStatuses: number[]; isBlocked: (row: ProjectRow) => boolean }
): Pick<HomeTotals, 'projects'> {
  return {
    projects: rows.filter(
      (row) => options.fundedStatuses.includes(Number(row.active)) && !options.isBlocked(row)
    ).length,
  }
}

/** Live totals, never below the verified ones: a lower number means a partial read. */
export function mergeTotals(
  live: Partial<Record<keyof HomeTotals, number | null | undefined>>
): HomeTotals {
  const pick = (key: keyof HomeTotals) => Math.max(VERIFIED_TOTALS[key], live[key] ?? 0)
  return { projects: pick('projects'), citizens: pick('citizens') }
}
