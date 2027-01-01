import { ethers } from 'ethers'
import { trackMintSuccess } from '../analytics/ga4'
import { claimMintEvent, MINT_REPORT_MAX_AGE_MS, type MintEvent } from '../analytics/mintMarkers'
import { recoveredMintEvidence, type UnresolvedCheckoutPayment } from './citizenCheckoutState'

/**
 * Lets only one tab send each event. The citizenship is claimed by wallet,
 * because a free one has no payment. The purchase is claimed apart from it, so
 * a tab that cannot prove the payment never blocks the tab that can.
 */
export function mintClaim(address: string, paymentTxHash?: string) {
  return (event: MintEvent): boolean => {
    const id = event === 'purchase' ? paymentTxHash : address
    // Hashed, so the browser does not keep the wallet or payment in plain text.
    return !id || claimMintEvent(event, ethers.utils.id(id.toLowerCase()))
  }
}

type RecoveredMintOptions = {
  /** `0x1` or `0x0` from the receipt. Empty while there is none. */
  readReceiptStatus: (txHash: string, chainId: number) => Promise<unknown>
  delay?: (ms: number) => Promise<unknown>
  track?: typeof trackMintSuccess
}

/**
 * Counts a citizenship that finished after its payment looked lost. A payment
 * the network turned down, or a full-price one it cannot confirm, is no proof
 * that this payment made the citizen, so nothing is counted for it.
 */
export async function reportRecoveredMint(
  payment: UnresolvedCheckoutPayment | null,
  {
    readReceiptStatus,
    delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    track = trackMintSuccess,
  }: RecoveredMintOptions
): Promise<void> {
  // An old sale would be credited to whatever ad brought the member back today.
  if (!payment || Date.now() - payment.submittedAt > MINT_REPORT_MAX_AGE_MS) return
  try {
    const { address, mode, txHash, chainId } = payment
    let status: unknown
    // The network may still be recovering from whatever interrupted the checkout.
    for (let attempt = 0; attempt < 4 && !status; attempt++) {
      if (!txHash || !chainId) break
      if (attempt > 0) await delay(1000 * 3 ** (attempt - 1))
      try {
        status = await readReceiptStatus(txHash, chainId)
      } catch {
        status = null
      }
    }
    if (status === '0x0' || status === 'reverted') return
    const evidence = recoveredMintEvidence(payment, status)
    if ((mode === 'direct' || mode === 'cross_chain') && !evidence.receipt) return
    track({ plan: 'citizen', ...evidence, claim: mintClaim(address, txHash) })
  } catch (err) {
    console.warn('Could not count the recovered citizenship:', err)
  }
}
