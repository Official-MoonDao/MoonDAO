import { formatEther } from 'ethers/lib/utils'

/** One network's answer to one question. `value` is null when it could not be read. */
export type NetworkRead = { network: string; value: bigint | null }

/**
 * A total over the networks that answered, and the ones that did not. `total` is null
 * when none did, so a failed read never looks like zero.
 */
export type NetworkTotal = { total: bigint | null; missing: string[] }

export function addUp(reads: NetworkRead[]): NetworkTotal {
  const known = reads.filter(({ value }) => value !== null)
  return {
    total: known.length
      ? known.reduce((sum, { value }) => sum + (value as bigint), BigInt(0))
      : null,
    missing: reads.filter(({ value }) => value === null).map(({ network }) => network),
  }
}

/** The new answers, with the last good one kept where a read failed this time. */
export function keepKnown(next: NetworkRead[], previous: NetworkRead[] | null): NetworkRead[] {
  if (!previous) return next
  return next.map((read) =>
    read.value === null ? previous.find(({ network }) => network === read.network) ?? read : read
  )
}

const SMALLEST_SHOWN = 0.0001

const toNumber = (wei: bigint) => Number(formatEther(wei.toString()))

/** Wei as ETH to four places. An amount too small for that is not rounded down to 0. */
export function formatEth(wei: bigint): string {
  if (wei === BigInt(0)) return '0 ETH'
  const eth = toNumber(wei)
  if (eth < SMALLEST_SHOWN) return `Under ${SMALLEST_SHOWN} ETH`
  return `${eth.toFixed(4)} ETH`
}

/** "1,234,567.1234". A balance too small for that is not rounded down to 0. */
export function formatVMooney(wei: bigint): string {
  const amount = toNumber(wei)
  if (amount > 0 && amount < SMALLEST_SHOWN) return `Under ${SMALLEST_SHOWN}`
  return amount.toLocaleString('en-US', { maximumFractionDigits: 4 })
}

/** The dollar value to go with it, or null when there is no price or nothing to show. */
export function formatEthInUsd(wei: bigint, ethPrice?: number | null): string | null {
  if (!ethPrice) return null
  const usd = toNumber(wei) * ethPrice
  if (!Number.isFinite(usd) || usd < 0.01) return null
  return usd.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

/** "Ethereum", "Ethereum and Base", "Ethereum, Arbitrum and Base". */
export function listNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
