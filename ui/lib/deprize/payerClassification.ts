import {
  DEPRIZE_FEE_ROUTER_ADDRESSES,
  DEPRIZE_MINT_ADDRESSES,
  MOONDAO_ARBITRUM_TREASURY,
} from 'const/config'

/** Lowercase 0x-prefixed 20-byte address, or null if the input is not an address. */
export function normalizeProtocolAddress(
  address: string | null | undefined
): string | null {
  if (typeof address !== 'string') return null
  const trimmed = address.trim()
  if (!trimmed) return null
  const withPrefix = /^0x/i.test(trimmed) ? trimmed : `0x${trimmed}`
  if (!/^0x[0-9a-fA-F]{40}$/i.test(withPrefix)) return null
  return withPrefix.toLowerCase()
}

/**
 * True when `address` is DePrizeMint or DePrizeFeeRouter on `chainSlug`.
 * Checksum, case, and missing 0x are ignored. Empty config slots never match.
 */
export function isProtocolPayer(
  address: string | null | undefined,
  chainSlug: string
): boolean {
  const normalized = normalizeProtocolAddress(address)
  if (!normalized) return false
  const mint = normalizeProtocolAddress(DEPRIZE_MINT_ADDRESSES[chainSlug])
  const feeRouter = normalizeProtocolAddress(DEPRIZE_FEE_ROUTER_ADDRESSES[chainSlug])
  return normalized === mint || normalized === feeRouter
}

// Executive Safe used by the Arbitrum prize-opening proposals in ui/scripts.
// A transaction executor, beneficiary, memo or ENS name is not proof of ownership.
const EXECUTIVE_SAFE = '0xdfc31084ad3887076913e5d0759a27c65a3c5291'

export function housePayerLabel(caller: string, chainSlug: string): string | null {
  if (chainSlug !== 'arbitrum') return null
  const address = normalizeProtocolAddress(caller)
  if (address === EXECUTIVE_SAFE) return 'MoonDAO Executive Safe'
  if (address === MOONDAO_ARBITRUM_TREASURY.toLowerCase()) return 'MoonDAO Treasury'
  return null
}
