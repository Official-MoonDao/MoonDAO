type ExpiryResult = { success: boolean; returnData: string }

/** Keep only confirmed memberships. A partial read is not an exact count. */
export async function unexpiredDirectory<T extends { id: unknown }>(
  rows: T[],
  blocked: Set<number>,
  now: number,
  readExpiries: (ids: number[]) => Promise<readonly ExpiryResult[]>
) {
  const entries = new Map<number, T>()
  for (const row of rows) {
    const id = Number(row.id)
    if (row.id == null || row.id === '' || !Number.isSafeInteger(id) || id < 0 || blocked.has(id)) {
      continue
    }
    entries.set(id, row)
  }

  const ids = Array.from(entries.keys())
  const valid: T[] = []
  let complete = true
  const chunkSize = 200
  for (let i = 0; i < ids.length; i += chunkSize) {
    const batch = ids.slice(i, i + chunkSize)
    try {
      const results = await readExpiries(batch)
      batch.forEach((id, index) => {
        const result = results[index]
        if (!result?.success || !/^0x[0-9a-f]{64}$/i.test(result.returnData)) {
          complete = false
        } else if (BigInt(result.returnData) > BigInt(now)) {
          valid.push(entries.get(id)!)
        }
      })
    } catch (error) {
      console.error('Error validating membership expirations:', error)
      complete = false
    }
  }
  return { valid, count: complete ? valid.length : null }
}
