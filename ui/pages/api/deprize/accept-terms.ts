import { authMiddleware } from 'middleware/authMiddleware'
import { ipRateLimit, rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { hashIp, recordTermsAcceptance } from '@/lib/deprize/acceptanceLog'
import { ACCEPTED_ATTESTATIONS, areAttestationsAccepted } from '@/lib/deprize/attestations'
import { DEPRIZE_TERMS_VERSION } from '@/lib/deprize/constants'
import { eligibilityMessage, isNonProdBypassEnabled, shouldMockSepoliaEligibility } from '@/lib/deprize/eligibility'
import { deprizeCountryFromHeaders } from '@/lib/deprize/edgeGeo'
import { countryForDePrize } from '@/lib/deprize/mockCountry'
import { mockedEligibilityResult, runEligibilityChecks } from '@/lib/deprize/runEligibility'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import { getClientIp } from '@/lib/geo'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const claimedWallet = typeof req.body?.wallet === 'string' ? req.body.wallet.trim() : ''
  const wallet = await walletFromSession(req, res, claimedWallet)
  const requestedTermsVersion =
    typeof req.body?.termsVersion === 'string' ? req.body.termsVersion.trim() : ''
  const accepted = req.body?.accepted === true

  if (!wallet) {
    return res.status(400).json({
      ok: false,
      reason: 'invalid-wallet',
      message: eligibilityMessage('invalid-wallet'),
    })
  }
  if (
    !accepted ||
    requestedTermsVersion !== DEPRIZE_TERMS_VERSION ||
    !areAttestationsAccepted(req.body?.attestations)
  ) {
    return res.status(400).json({
      ok: false,
      reason: 'terms-not-accepted',
      message: eligibilityMessage('terms-not-accepted'),
    })
  }

  const chainId = Number(req.body?.chainId)
  const mockSepolia = shouldMockSepoliaEligibility(chainId)
  const mockHeader = req.headers['x-deprize-mock-country']
  const decision = mockSepolia
    ? mockedEligibilityResult(
        countryForDePrize({
          headerCountry: deprizeCountryFromHeaders(req),
          mockHeader: Array.isArray(mockHeader) ? mockHeader[0] : mockHeader,
        })
      )
    : await runEligibilityChecks(req, wallet, { surface: 'accept-terms' })
  if (!decision.allowed) {
    return res.status(403).json({
      ok: false,
      ...decision,
      message: eligibilityMessage(decision.reason),
    })
  }

  const termsVersion = DEPRIZE_TERMS_VERSION
  const payloadNameOptIn = req.body?.payloadNameOptIn === true
  const logged = await recordTermsAcceptance({
    wallet,
    termsVersion,
    timestamp: new Date().toISOString(),
    country: decision.country ?? deprizeCountryFromHeaders(req),
    region: decision.region,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
    ipHash: hashIp(getClientIp(req)),
    attestations: ACCEPTED_ATTESTATIONS,
    surface: 'accept-terms',
    payloadNameOptIn,
    recordVersion: 2,
  })

  if (!logged && !isNonProdBypassEnabled() && !mockSepolia) {
    return res.status(503).json({
      ok: false,
      reason: 'screening-unavailable',
      message: 'Could not record acceptance. Try again shortly.',
    })
  }

  return res.status(200).json({ ok: true, wallet, termsVersion, payloadNameOptIn })
}

export default withMiddleware(handler, authMiddleware, rateLimit, ipRateLimit('deprize-accept-terms', 30, '1 m'))
