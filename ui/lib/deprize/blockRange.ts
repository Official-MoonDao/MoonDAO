/**
 * Reads logs between two blocks, both included. Asks for the whole range first,
 * then halves the step each time the node calls it too wide. Nodes differ a lot
 * here (10,000 blocks on one, 10 million on the next), so starting small would
 * turn one refusal into thousands of requests.
 */
export async function readBlockRange<T>(args: {
  fromBlock: bigint
  toBlock: bigint
  /** Give up when even a step this small is refused. */
  minStep: bigint
  read: (from: bigint, to: bigint) => Promise<T[]>
  isTooWide: (error: unknown) => boolean
}): Promise<T[]> {
  const { fromBlock, toBlock, minStep, read, isTooWide } = args
  const out: T[] = []
  let step = toBlock - fromBlock + 1n
  let from = fromBlock
  while (from <= toBlock) {
    const last = from + step - 1n
    const to = last > toBlock ? toBlock : last
    try {
      for (const row of await read(from, to)) out.push(row)
      from = to + 1n
    } catch (error) {
      if (!isTooWide(error) || step <= minStep) throw error
      const half = step / 2n
      step = half < minStep ? minStep : half
    }
  }
  return out
}
