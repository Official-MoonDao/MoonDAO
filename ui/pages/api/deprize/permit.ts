import { authMiddleware } from 'middleware/authMiddleware'
import { ipRateLimit, rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import type { Hex } from 'viem'
import { hashIp, recordTermsAcceptance } from '@/lib/deprize/acceptanceLog'
import { ACCEPTED_ATTESTATIONS, areAttestationsAccepted } from '@/lib/deprize/attestations'
import {
  complianceSignerAddress,
  mintAddressForChain,
  permitTtlSeconds,
  signCompliancePermit,
} from '@/lib/deprize/compliancePermit'
import { DEPRIZE_TERMS_VERSION } from '@/lib/deprize/constants'
import { bypassAllowsChain, eligibilityMessage, isNonProdBypassEnabled, shouldMockSepoliaEligibility } from '@/lib/deprize/eligibility'
import { deprizeCountryFromHeaders } from '@/lib/deprize/edgeGeo'
import { countryForDePrize } from '@/lib/deprize/mockCountry'
import { buildPermitIssuanceRecord, recordPermitIssuance } from '@/lib/deprize/permitLog'
import { mockedEligibilityResult, runEligibilityChecks } from '@/lib/deprize/runEligibility'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import { getClientIp } from '@/lib/geo'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  const deprizeId = Number(req.body?.deprizeId)
  const chainId = Number(req.body?.chainId)
  const accepted = req.body?.accepted === true
  const requestedTermsVersion =
    typeof req.body?.termsVersion === 'string' ? req.body.termsVersion.trim() : ''

  if (!wallet) {
    return res.status(400).json({
      allowed: false,
      reason: 'invalid-wallet',
      message: eligibilityMessage('invalid-wallet'),
    })
  }
  if (!Number.isInteger(deprizeId) || deprizeId < 0) {
    return res.status(400).json({ error: 'Invalid deprizeId' })
  }
  if (!Number.isInteger(chainId) || chainId <= 0) {
    return res.status(400).json({ error: 'Invalid chainId' })
  }
  if (
    !accepted ||
    requestedTermsVersion !== DEPRIZE_TERMS_VERSION ||
    !areAttestationsAccepted(req.body?.attestations)
  ) {
    return res.status(400).json({
      allowed: false,
      reason: 'terms-not-accepted',
      message: eligibilityMessage('terms-not-accepted'),
    })
  }

  const mintAddress = mintAddressForChain(chainId)
  if (!/^0x[a-fA-F0-9]{40}$/.test(mintAddress)) {
    return res.status(503).json({
      allowed: false,
      reason: 'permit-unavailable',
      message: eligibilityMessage('permit-unavailable'),
    })
  }

  if (!bypassAllowsChain(chainId)) {
    return res.status(503).json({
      allowed: false,
      reason: 'permit-unavailable',
      message: 'This server skips eligibility checks, so it only authorizes Sepolia bets.',
    })
  }

  const mockSepolia = shouldMockSepoliaEligibility(chainId)
  const mockHeader = req.headers['x-deprize-mock-country']
  const decision = mockSepolia
    ? mockedEligibilityResult(
        countryForDePrize({
          headerCountry: deprizeCountryFromHeaders(req),
          mockHeader: Array.isArray(mockHeader) ? mockHeader[0] : mockHeader,
        })
      )
    : await runEligibilityChecks(req, wallet, { surface: 'permit' })
  if (!decision.allowed) {
    return res.status(403).json({
      ...decision,
      message: eligibilityMessage(decision.reason),
    })
  }

  const termsVersion = DEPRIZE_TERMS_VERSION
  const ipHash = hashIp(getClientIp(req))
  const logged = await recordTermsAcceptance({
    wallet,
    termsVersion,
    timestamp: new Date().toISOString(),
    country: decision.country ?? deprizeCountryFromHeaders(req),
    region: decision.region,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
    ipHash,
    attestations: ACCEPTED_ATTESTATIONS,
    surface: 'permit',
  })
  const bypass = isNonProdBypassEnabled() || mockSepolia
  if (!logged && !bypass) {
    return res.status(503).json({
      allowed: false,
      reason: 'screening-unavailable',
      message: 'Could not record acceptance. Try again shortly.',
    })
  }

  const country = decision.country
  if ((!country && !bypass) || !ipHash) {
    return res.status(503).json({
      allowed: false,
      reason: 'screening-unavailable',
      message: eligibilityMessage('screening-unavailable'),
    })
  }

  if (!complianceSignerAddress()) {
    console.error('[deprize] permit signer missing: set DEPRIZE_COMPLIANCE_SIGNER_KEY')
    return res.status(503).json({
      allowed: false,
      reason: 'permit-unavailable',
      message: bypass
        ? 'Bet permits are not configured on this server. Set DEPRIZE_COMPLIANCE_SIGNER_KEY.'
        : eligibilityMessage('permit-unavailable'),
    })
  }

  const deadline = BigInt(Math.floor(Date.now() / 1000) + permitTtlSeconds())
  const issuedAt = new Date().toISOString()
  try {
    const signature = await signCompliancePermit({
      wallet: wallet as Hex,
      deprizeId: BigInt(deprizeId),
      deadline,
      chainId,
      mintAddress: mintAddress as Hex,
    })
    const issuance = buildPermitIssuanceRecord({
      wallet: wallet as Hex,
      deprizeId: BigInt(deprizeId),
      deadline,
      chainId,
      mintAddress: mintAddress as Hex,
      issuedAt,
      country,
      region: decision.region,
      ipHash,
      connectionKind: decision.connectionKind,
      eligibilityReason: decision.reason,
      termsVersion,
      attestations: ACCEPTED_ATTESTATIONS,
    })
    const recorded = await recordPermitIssuance(issuance)
    if (!recorded && !bypass) {
      return res.status(503).json({
        allowed: false,
        reason: 'screening-unavailable',
        message: 'Could not record the permit. Try again shortly.',
      })
    }
    return res.status(200).json({
      allowed: true,
      reason: decision.reason,
      country: decision.country,
      deadline: deadline.toString(),
      signature,
      mintAddress,
      permitHash: issuance.permitHash,
    })
  } catch (err) {
    console.error('[deprize] permit sign failed', err)
    return res.status(503).json({
      allowed: false,
      reason: 'permit-unavailable',
      message: eligibilityMessage('permit-unavailable'),
    })
  }
}

export default withMiddleware(handler, authMiddleware, rateLimit, ipRateLimit('deprize-permit', 30, '1 m'))
