import { gasBudgetWei, isSponsoredCall } from './sponsorship'

type Fetcher = typeof fetch
type TokenSource = () => Promise<string | null>

export type SponsoredTx = { chainId: number; to?: unknown; value?: unknown }

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function post(
  url: string,
  body: Record<string, unknown>,
  getToken: TokenSource,
  fetcher: Fetcher
): Promise<{ status: number; body: any }> {
  const token = await getToken().catch(() => null)
  const res = await fetcher(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

/**
 * Before a sponsored call: make sure the wallet holds the gas budget, asking
 * the HSM to top it up when it does not. Never throws. If the top-up is
 * refused the send goes ahead and the wallet reports any shortfall itself.
 *
 * `getBalance` reads the wallet's balance on the transaction's chain, or
 * returns null when it cannot. A wallet that already holds the budget skips
 * the request, so a funded wallet pays no extra round trip.
 */
export async function ensureSponsoredGas(input: {
  wallet: string
  tx: SponsoredTx
  getBalance: () => Promise<bigint | null>
  getToken: TokenSource
  fetcher?: Fetcher
  settleMs?: number
}): Promise<'not-sponsored' | 'funded' | 'topped-up' | 'unavailable'> {
  const { wallet, tx } = input
  if (!isSponsoredCall(tx)) return 'not-sponsored'
  const budget = gasBudgetWei(tx.chainId)
  try {
    const balance = await input.getBalance().catch(() => null)
    if (balance !== null && balance >= budget) return 'funded'

    const reply = await post(
      '/api/gas/sponsor',
      { wallet, chainId: tx.chainId, to: tx.to },
      input.getToken,
      input.fetcher ?? fetch
    )
    if (reply.body?.funded) return 'funded'
    if (!reply.body?.sponsored) return 'unavailable'

    // The server waited for the top-up to confirm, but the wallet's own RPC
    // can trail it by a block. Give it a moment to see the balance.
    const deadline = Date.now() + (input.settleMs ?? 6_000)
    while (Date.now() < deadline) {
      const seen = await input.getBalance().catch(() => null)
      if (seen === null || seen >= budget) break
      await sleep(500)
    }
    return 'topped-up'
  } catch (err) {
    console.warn('[gas] top-up request failed', err)
    return 'unavailable'
  }
}

/**
 * After a sponsored call: ask the HSM to send the fee back. Never throws, and
 * is meant to run without being awaited. A 202 means the transaction is not
 * mined yet, so ask again a few times.
 */
export async function refundSponsoredGas(input: {
  wallet: string
  tx: SponsoredTx
  txHash: string
  getToken: TokenSource
  fetcher?: Fetcher
  retryDelayMs?: number
  maxAttempts?: number
}): Promise<'not-sponsored' | 'refunded' | 'declined' | 'pending' | 'unavailable'> {
  const { wallet, tx, txHash } = input
  if (!isSponsoredCall(tx)) return 'not-sponsored'
  const attempts = input.maxAttempts ?? 4
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await sleep(input.retryDelayMs ?? 5_000)
      const reply = await post(
        '/api/gas/refund',
        { wallet, chainId: tx.chainId, txHash },
        input.getToken,
        input.fetcher ?? fetch
      )
      if (reply.status === 202) continue
      if (reply.body?.refunded) return 'refunded'
      return reply.status === 200 ? 'declined' : 'unavailable'
    }
    return 'pending'
  } catch (err) {
    console.warn('[gas] refund request failed', err)
    return 'unavailable'
  }
}
