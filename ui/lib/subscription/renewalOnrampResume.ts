import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useEffect } from 'react'
import { matchesOnrampReturnIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useActiveAccount } from '@/lib/wallet/hooks'

/**
 * Which renewal a card / MoonPay / Coinbase checkout was funding. A 3-D Secure
 * or KYC redirect reloads the page and closes the renewal dialog; this lets the
 * host that owns that renewal reopen it and finish the extension.
 */

const KEY = 'moondao.renewalOnrampResume'
// Matches the onramp return intent TTL.
const TTL_MS = 45 * 60 * 1000

export type RenewalType = 'citizen' | 'team'
export type RenewalResume = {
  type: RenewalType
  tokenId: string
  /** The price on the screen when the person left to buy ETH, in wei. */
  priceWei?: string
  ts: number
}

export function renewalOnrampContext(type: RenewalType): string {
  return type === 'team' ? 'team-renewal' : 'citizen-renewal'
}

export function renewalResumeMatches(
  resume: RenewalResume | null,
  expected: { type: RenewalType; tokenId: string },
  now = Date.now()
): boolean {
  if (!resume || !expected.tokenId) return false
  if (now - resume.ts > TTL_MS) return false
  return resume.type === expected.type && resume.tokenId === expected.tokenId
}

export function saveRenewalResume(
  type: RenewalType,
  tokenId: string,
  priceWei?: bigint | null
): void {
  if (typeof window === 'undefined' || !tokenId) return
  try {
    const payload: RenewalResume = { type, tokenId, priceWei: priceWei?.toString(), ts: Date.now() }
    window.localStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    // Storage may be unavailable — the user just extends again by hand.
  }
}

export function readRenewalResume(): RenewalResume | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as RenewalResume) : null
  } catch {
    return null
  }
}

export function clearRenewalResume(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // no-op
  }
}

/**
 * True when this renewal's checkout was interrupted by a redirect. Coinbase
 * returns with `onrampSuccess`; card and MoonPay leave their return intent
 * behind only when the flow did not finish in place.
 */
export function isRenewalResumePending(params: {
  type: RenewalType
  tokenId: string
  address: string | undefined
  onrampSuccess: boolean
}): boolean {
  if (!params.address) return false
  if (!renewalResumeMatches(readRenewalResume(), params)) return false
  if (params.onrampSuccess) return true
  return matchesOnrampReturnIntent(readOnrampReturnIntent(), {
    address: params.address,
    chainSlug: getChainSlug(DEFAULT_CHAIN_V5),
    context: renewalOnrampContext(params.type),
  })
}

// Several hosts can render the same renewal on one page (dashboard layouts,
// the global expired-citizen dialog). Only the first one reopens it.
let claimed = false

export function useReopenRenewalAfterOnramp(
  params: { type: RenewalType; tokenId: unknown; enabled?: boolean },
  open: () => void
) {
  const router = useRouter()
  const address = useActiveAccount()?.address
  const onrampSuccess = router?.query?.onrampSuccess === 'true'
  const tokenId = params.tokenId == null ? '' : String(params.tokenId)
  const { type, enabled = true } = params

  useEffect(() => {
    if (claimed || !enabled) return
    if (!isRenewalResumePending({ type, tokenId, address, onrampSuccess })) return
    claimed = true
    open()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, tokenId, address, enabled, onrampSuccess])
}
