export const getBlocksInTimeframe = (chain: any, minutes: number): number => {
  // Block times in seconds for different chains
  const blockTimes: { [key: string]: number } = {
    arbitrum: 4, // ~4 seconds per block
    'arbitrum-sepolia': 4,
    sepolia: 12, // ~12 seconds per block
    ethereum: 12, // ~12 seconds per block
  }

  const chainName = chain.name?.toLowerCase() || 'arbitrum'
  const blockTime = blockTimes[chainName] || 4 // Default to Arbitrum timing

  return Math.floor((minutes * 60) / blockTime)
}

/** How many blocks ago a transaction landed, and how many blocks fit in `minutes`. */
export async function transactionAge(
  provider: { getBlockNumber: () => Promise<number> },
  chain: any,
  blockNumber: bigint | number,
  minutes: number
): Promise<{ blocks: number; maxBlocks: number; tooOld: boolean }> {
  const blocks = (await provider.getBlockNumber()) - Number(blockNumber)
  const maxBlocks = getBlocksInTimeframe(chain, minutes)
  return { blocks, maxBlocks, tooOld: blocks > maxBlocks }
}
