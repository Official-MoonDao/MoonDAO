import { providers } from 'ethers'
import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { probeCitizen } from '@/lib/citizen/probeCitizen'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import {
  release,
  reserveCount,
  reserveSpend,
  sendGasFromHSM,
  type Reservation,
} from '@/lib/gas/server'
import {
  GAS_TOPUPS_PER_DAY,
  gasBudgetWei,
  gasDay,
  gasTopUpKey,
  gasTopUpWei,
  isSponsoredCall,
} from '@/lib/gas/sponsorship'
import { hsmRpcForChain, isHSMAvailable } from '@/lib/google/hsm-signer'
import { jsonRpcWithFallback } from '@/lib/rpc/serverJsonRpc'
import { getChainById } from '@/lib/thirdweb/chain'

export const config = { maxDuration: 60 }

// Tops a Citizen's wallet up to one gas budget before a sponsored call, so a
// wallet with no ETH can still sign it. A wallet that already holds the budget
// passes straight through; /api/gas/refund pays its fee back afterwards.
//
// Top-ups are for Citizens only. A signed-in account is free to create, and
// ETH sent ahead of a transaction can simply be kept.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  if (!wallet) {
    return res.status(400).json({ sponsored: false, message: 'Connect your wallet first.' })
  }

  const chainId = Number(req.body?.chainId)
  const chain = Number.isInteger(chainId) ? getChainById(chainId) : undefined
  if (!chain || !isSponsoredCall({ chainId, to: req.body?.to })) {
    return res.status(400).json({ sponsored: false, message: 'This action is not sponsored.' })
  }

  // Check the balance before the Citizen and HSM gates, so a funded wallet
  // proceeds even when this server has no signer.
  let balance: bigint
  try {
    const rpc = hsmRpcForChain(chainId)
    const raw = await jsonRpcWithFallback(chainId, 'eth_getBalance', [wallet, 'latest'], {
      timeoutMs: 5_000,
    }).catch(async () => {
      const b = await new providers.StaticJsonRpcProvider(rpc, chainId).getBalance(wallet)
      return b.toString()
    })
    balance = BigInt(raw)
  } catch (err) {
    console.error('[gas] balance read failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not check your gas balance. Try again.',
    })
  }
  const topUp = gasTopUpWei(balance, gasBudgetWei(chainId))
  if (topUp <= 0n) {
    return res.status(200).json({ sponsored: false, funded: true })
  }

  const citizen = await probeCitizen(chain, wallet)
  if (citizen.status !== 'citizen') {
    return res.status(403).json({
      sponsored: false,
      message:
        citizen.status === 'error'
          ? 'Could not confirm your Citizenship. Try again.'
          : 'Gas is covered for Citizens. Add a little ETH for gas and try again.',
    })
  }

  if (!isHSMAvailable()) {
    return res.status(503).json({
      sponsored: false,
      message: 'Gas sponsorship is not configured on this server.',
    })
  }

  // A dead counter must not block a Citizen's action, so these fail open.
  let slot: Reservation | null = null
  let spend: Reservation | null = null
  try {
    const reserved = await reserveCount(
      gasTopUpKey(chainId, wallet, gasDay(new Date())),
      GAS_TOPUPS_PER_DAY
    )
    if (reserved === 'capped') {
      return res.status(429).json({
        sponsored: false,
        message: 'Gas sponsorship is used up for today. Add a little ETH for gas and try again.',
      })
    }
    slot = reserved
    const spent = await reserveSpend(chainId, topUp)
    if (spent === 'capped') {
      await release(slot)
      return res.status(429).json({
        sponsored: false,
        message: 'Gas sponsorship is paused for today. Add a little ETH for gas and try again.',
      })
    }
    spend = spent
  } catch (err) {
    console.error('[gas] top-up counters unavailable', err)
  }

  try {
    const txHash = await sendGasFromHSM(wallet, topUp, chainId)
    return res.status(200).json({ sponsored: true, txHash })
  } catch (err) {
    await release(slot)
    await release(spend)
    console.error('[gas] top-up failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not cover gas for this action. Try again.',
    })
  }
}

export default withMiddleware(handler, authMiddleware, rateLimit)
