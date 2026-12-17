import { providers } from 'ethers'
import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import {
  gasRedis,
  release,
  reserveCount,
  reserveSpend,
  sendGasFromHSM,
  type Reservation,
} from '@/lib/gas/server'
import {
  GAS_REFUND_DEDUPE_TTL_SECONDS,
  GAS_REFUNDS_PER_DAY,
  SPONSORED_CHAIN_SLUGS,
  decideRefund,
  gasDay,
  gasRefundCountKey,
  gasRefundTxKey,
} from '@/lib/gas/sponsorship'
import { hsmRpcForChain, isHSMAvailable } from '@/lib/google/hsm-signer'

export const config = { maxDuration: 60 }

const RECEIPT_WAIT_MS = 20_000
const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/

// Pays back the fee a signed-in wallet spent on a sponsored call. Everything
// is read from the chain: the caller only names a transaction. It must be the
// session wallet's own, a successful zero-value call to a MoonDAO contract,
// mined within the last hour, and not refunded before.
//
// Unlike a top-up this cannot be kept without spending: the wallet only gets
// back what it already paid. So any signed-in wallet qualifies, and the
// counters fail closed, since a missed refund costs the user a few cents.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  if (!wallet) {
    return res.status(400).json({ refunded: false, reason: 'no-wallet' })
  }

  const chainId = Number(req.body?.chainId)
  const txHash = typeof req.body?.txHash === 'string' ? req.body.txHash.trim() : ''
  if (!SPONSORED_CHAIN_SLUGS[chainId] || !TX_HASH_RE.test(txHash)) {
    return res.status(400).json({ refunded: false, reason: 'bad-request' })
  }
  if (!isHSMAvailable()) {
    return res.status(503).json({ refunded: false, reason: 'no-signer' })
  }

  const provider = new providers.StaticJsonRpcProvider(hsmRpcForChain(chainId), chainId)

  let receipt: providers.TransactionReceipt | null
  try {
    receipt = await provider.waitForTransaction(txHash, 1, RECEIPT_WAIT_MS)
  } catch {
    receipt = null
  }
  // Not mined yet. The client asks again.
  if (!receipt) return res.status(202).json({ refunded: false, pending: true })

  let decision
  try {
    const [tx, block] = await Promise.all([
      provider.getTransaction(txHash),
      provider.getBlock(receipt.blockNumber),
    ])
    if (!tx || !block) return res.status(202).json({ refunded: false, pending: true })
    decision = decideRefund({
      chainId,
      wallet,
      from: receipt.from,
      to: receipt.to,
      value: BigInt(tx.value.toString()),
      succeeded: receipt.status === 1,
      gasUsed: BigInt(receipt.gasUsed.toString()),
      effectiveGasPrice: BigInt((receipt.effectiveGasPrice ?? tx.gasPrice ?? 0).toString()),
      minedAtSeconds: block.timestamp,
      nowSeconds: Math.floor(Date.now() / 1000),
    })
  } catch (err) {
    console.error('[gas] refund lookup failed', err)
    return res.status(503).json({ refunded: false, reason: 'lookup-failed' })
  }
  if (!decision.refund) {
    return res.status(200).json({ refunded: false, reason: decision.reason })
  }

  const txKey = gasRefundTxKey(chainId, txHash)
  let claimed = false
  let slot: Reservation | null = null
  let spend: Reservation | null = null
  const undo = async () => {
    await release(slot)
    await release(spend)
    if (claimed) await gasRedis.del(txKey).catch(() => {})
  }

  try {
    const first = await gasRedis.set(txKey, wallet.toLowerCase(), {
      nx: true,
      ex: GAS_REFUND_DEDUPE_TTL_SECONDS,
    })
    if (first !== 'OK') {
      return res.status(200).json({ refunded: false, reason: 'already-refunded' })
    }
    claimed = true

    const reserved = await reserveCount(
      gasRefundCountKey(chainId, wallet, gasDay(new Date())),
      GAS_REFUNDS_PER_DAY
    )
    if (reserved === 'capped') {
      await undo()
      return res.status(429).json({ refunded: false, reason: 'wallet-capped' })
    }
    slot = reserved

    const spent = await reserveSpend(chainId, decision.wei)
    if (spent === 'capped') {
      await undo()
      return res.status(429).json({ refunded: false, reason: 'budget-capped' })
    }
    spend = spent
  } catch (err) {
    await undo()
    console.error('[gas] refund counters unavailable', err)
    return res.status(503).json({ refunded: false, reason: 'counter-unavailable' })
  }

  try {
    const refundTxHash = await sendGasFromHSM(wallet, decision.wei, chainId)
    return res
      .status(200)
      .json({ refunded: true, txHash: refundTxHash, wei: decision.wei.toString() })
  } catch (err) {
    // The send can fail after it was broadcast. Keep the hash claimed so a
    // retry can never pay the same transaction twice.
    await release(slot)
    await release(spend)
    console.error('[gas] refund failed', err)
    return res.status(503).json({ refunded: false, reason: 'send-failed' })
  }
}

export default withMiddleware(handler, authMiddleware, rateLimit)
