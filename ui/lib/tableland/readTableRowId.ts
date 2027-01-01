/**
 * The row a jobs or marketplace table write touched. Both contracts log it the same way:
 * `Inserted(uint256 indexed id, uint256 indexed teamId)`.
 */
export function readTableRowId(receipt: any, tableAddress?: string): string | undefined {
  const log = receipt?.logs?.find(
    (entry: any) =>
      entry?.address?.toLowerCase() === tableAddress?.toLowerCase() && entry?.topics?.length === 3
  )
  return log ? BigInt(log.topics[1]).toString() : undefined
}
