import { DEFAULT_CHAIN_V5 } from 'const/config'
import { providers } from 'ethers'
import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { probeCitizen } from '@/lib/citizen/probeCitizen'
import {
  CONTRIBUTION_GAS_SPONSORSHIPS_PER_DAY,
  contributionGasBudgetWei,
  contributionGasSponsorKey,
  contributionGasTopUpWei,
} from '@/lib/contributions/contributionGas'
import { contributionsTable } from '@/lib/contributions/onchain'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import { release, reserveCount, type Reservation } from '@/lib/gas/server'
import { hsmRpcForChain, isHSMAvailable, sendEthFromHSM } from '@/lib/google/hsm-signer'
import { getChainSlug } from '@/lib/thirdweb/chain'

// Tops up a Citizen's wallet so a Privy embedded wallet with no ETH can sign
// `Contributions.submit`. Only the default chain, and only for a wallet that
// holds an unexpired Citizen, since the contract would revert for anyone else.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  if (!wallet) {
    return res.status(400).json({ sponsored: false, message: 'Connect your wallet to submit.' })
  }

  const chain = DEFAULT_CHAIN_V5
  const chainId = chain.id
  if (Number(req.body?.chainId) !== chainId || !contributionsTable(getChainSlug(chain))) {
    return res.status(400).json({
      sponsored: false,
      message: 'Contributions are not available on this network yet.',
    })
  }

  // Check the balance before the Citizen and HSM gates, so a funded wallet
  // proceeds even when this server has no signer.
  let balance
  try {
    balance = await new providers.JsonRpcProvider(hsmRpcForChain(chainId)).getBalance(wallet)
  } catch (err) {
    console.error('[contributions] gas balance read failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not check your gas balance. Try again.',
    })
  }
  const topUp = contributionGasTopUpWei(
    BigInt(balance.toString()),
    contributionGasBudgetWei(chainId)
  )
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
          : 'Only Citizens can submit contributions.',
    })
  }

  if (!isHSMAvailable()) {
    return res.status(503).json({
      sponsored: false,
      message: 'Gas sponsorship is not configured on this server.',
    })
  }

  let slot: Reservation | 'capped' | null = null
  try {
    slot = await reserveCount(
      contributionGasSponsorKey(chainId, wallet),
      CONTRIBUTION_GAS_SPONSORSHIPS_PER_DAY
    )
  } catch (err) {
    // Only Citizens get this far, so a dead counter must not block a submission.
    console.error('[contributions] gas rate limit unavailable', err)
  }
  if (slot === 'capped') {
    return res.status(429).json({
      sponsored: false,
      message: 'Gas sponsorship is used up for today. Add a little ETH for gas and try again.',
    })
  }

  try {
    const txHash = await sendEthFromHSM(wallet, topUp, chainId)
    return res.status(200).json({ sponsored: true, txHash })
  } catch (err) {
    await release(slot)
    console.error('[contributions] gas sponsorship failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not cover gas for this submission. Try again.',
    })
  }
}

export default withMiddleware(handler, authMiddleware, rateLimit)
