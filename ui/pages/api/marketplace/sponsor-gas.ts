import { Redis } from '@upstash/redis'
import { DEFAULT_CHAIN_V5, USDC_ADDRESSES } from 'const/config'
import { Contract, providers } from 'ethers'
import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import { hsmRpcForChain, isHSMAvailable, sendEthFromHSM } from '@/lib/google/hsm-signer'
import {
  isEligibleForMarketplaceGas,
  MARKETPLACE_GAS_GLOBAL_SPONSORSHIPS_PER_DAY,
  MARKETPLACE_GAS_SPONSOR_TTL_SECONDS,
  MARKETPLACE_GAS_SPONSORSHIPS_PER_DAY,
  marketplaceGasBudgetWei,
  marketplaceGasGlobalKey,
  marketplaceGasRequiredUsdcUnits,
  marketplaceGasSponsorKey,
  marketplaceGasTopUpWei,
} from '@/lib/marketplace/marketplaceGas'
import { fetchListingById } from '@/lib/marketplace/marketplaceTable'
import { getChainSlug } from '@/lib/thirdweb/chain'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
})

const ERC20_BALANCE_ABI = ['function balanceOf(address) view returns (uint256)']

async function reserve(key: string, limit: number): Promise<boolean> {
  const used = await redis.incr(key)
  if (used === 1) await redis.expire(key, MARKETPLACE_GAS_SPONSOR_TTL_SECONDS)
  if (used > limit) {
    await release(key)
    return false
  }
  return true
}

async function release(key: string) {
  try {
    await redis.decr(key)
  } catch {
    // Ignore release race or unreachable Redis.
  }
}

// Fails closed: without Redis there is no cap on HSM spend.
async function reserveSlot(
  chainId: number,
  wallet: string
): Promise<'ok' | 'capped' | 'unavailable'> {
  const walletKey = marketplaceGasSponsorKey(chainId, wallet)
  const globalKey = marketplaceGasGlobalKey(chainId)
  try {
    if (!(await reserve(walletKey, MARKETPLACE_GAS_SPONSORSHIPS_PER_DAY))) return 'capped'
    if (!(await reserve(globalKey, MARKETPLACE_GAS_GLOBAL_SPONSORSHIPS_PER_DAY))) {
      await release(walletKey)
      return 'capped'
    }
    return 'ok'
  } catch (err) {
    console.error('[marketplace] gas rate limit unavailable', err)
    return 'unavailable'
  }
}

async function releaseSlot(chainId: number, wallet: string) {
  await release(marketplaceGasSponsorKey(chainId, wallet))
  await release(marketplaceGasGlobalKey(chainId))
}

// Tops up a USDC buyer's wallet with a tiny amount of ETH on the default chain
// (Arbitrum) so first-time card buyers who received USDC with 0 ETH can sign
// their ERC-20 transfer without getting stranded on gas. Only for an active
// USDC listing the wallet can already pay for.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  if (!wallet) {
    return res.status(400).json({ sponsored: false, message: 'Connect your wallet to continue.' })
  }

  const chain = DEFAULT_CHAIN_V5
  const chainId = chain.id
  const usdcAddress = USDC_ADDRESSES[getChainSlug(chain)]
  if (Number(req.body?.chainId) !== chainId || !usdcAddress) {
    return res.status(400).json({
      sponsored: false,
      message: 'Gas sponsorship is only available on the default network.',
    })
  }

  const listingId = Number(req.body?.listingId)
  if (!Number.isInteger(listingId) || listingId < 0) {
    return res.status(400).json({ sponsored: false, message: 'Missing listing.' })
  }

  let requiredUsdcUnits: bigint | null
  try {
    requiredUsdcUnits = marketplaceGasRequiredUsdcUnits(await fetchListingById(chain, listingId))
  } catch (err) {
    console.error('[marketplace] gas listing lookup failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not load this listing. Try again.',
    })
  }
  if (requiredUsdcUnits === null) {
    return res.status(403).json({
      sponsored: false,
      message: 'Gas sponsorship is only available for active USDC listings.',
    })
  }

  const provider = new providers.JsonRpcProvider(hsmRpcForChain(chainId))

  let ethBalance
  try {
    ethBalance = await provider.getBalance(wallet)
  } catch (err) {
    console.error('[marketplace] gas balance read failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not check your gas balance. Try again.',
    })
  }

  const topUp = marketplaceGasTopUpWei(
    BigInt(ethBalance.toString()),
    marketplaceGasBudgetWei(chainId)
  )
  if (topUp <= 0n) {
    return res.status(200).json({ sponsored: false, funded: true })
  }

  let usdcBalanceUnits: bigint
  try {
    const usdcContract = new Contract(usdcAddress, ERC20_BALANCE_ABI, provider)
    const raw = await usdcContract.balanceOf(wallet)
    usdcBalanceUnits = BigInt(raw.toString())
  } catch (err) {
    console.error('[marketplace] USDC balance check failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not verify your USDC balance. Try again.',
    })
  }

  if (!isEligibleForMarketplaceGas(usdcBalanceUnits, requiredUsdcUnits)) {
    return res.status(403).json({
      sponsored: false,
      message: 'Add enough USDC on Arbitrum to cover this listing before purchasing.',
    })
  }

  if (!isHSMAvailable()) {
    return res.status(503).json({
      sponsored: false,
      message: 'Gas sponsorship is not configured on this server.',
    })
  }

  const slot = await reserveSlot(chainId, wallet)
  if (slot === 'capped') {
    return res.status(429).json({
      sponsored: false,
      message: 'Daily gas sponsorship limit reached. Add a little ETH for gas and try again.',
    })
  }
  if (slot === 'unavailable') {
    return res.status(503).json({
      sponsored: false,
      message: 'Gas sponsorship is temporarily unavailable. Add a little ETH for gas and try again.',
    })
  }

  try {
    const txHash = await sendEthFromHSM(wallet, topUp, chainId)
    return res.status(200).json({ sponsored: true, txHash })
  } catch (err) {
    await releaseSlot(chainId, wallet)
    console.error('[marketplace] gas sponsorship failed', err)
    return res.status(503).json({
      sponsored: false,
      message: 'Could not cover gas for this purchase. Try again.',
    })
  }
}

export default withMiddleware(handler, authMiddleware, rateLimit)
