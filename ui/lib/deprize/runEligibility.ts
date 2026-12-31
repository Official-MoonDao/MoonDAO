import type { NextApiRequest } from 'next'
import { getClientIp } from '@/lib/geo'
import { hashIp } from './acceptanceLog'
import { deprizeCountryFromHeaders, deprizeRegionFromHeaders } from './edgeGeo'
import {
  evaluateEligibility,
  isHexAddress,
  isNonProdBypassEnabled,
  type EligibilityDecision,
} from './eligibility'
import { screenWallet } from './sanctions'
import { checkVpnOrProxy, type ConnectionKind } from './vpnCheck'
import { sendComplianceAlert } from './complianceAlerts'
import { isInsiderWallet } from './insiderWallets'
import { countryForDePrize } from './mockCountry'
import {
  denyWallet,
  getWalletDenial,
  recordObservation,
  shouldCreatePermanentDenial,
  type EligibilitySurface,
} from './walletObservations'

export type { EligibilitySurface }

export type EligibilityRunResult = EligibilityDecision & {
  region: string | null
  connectionKind: ConnectionKind
}

/** Allowed result used when Sepolia screening is mocked. */
export function mockedEligibilityResult(country: string | null): EligibilityRunResult {
  return {
    allowed: true,
    reason: 'dev-bypass',
    country,
    region: null,
    connectionKind: 'clear',
  }
}

export async function runEligibilityChecks(
  req: NextApiRequest,
  wallet: string | null | undefined,
  options: { surface: EligibilitySurface }
): Promise<EligibilityRunResult> {
  const headerCountry = deprizeCountryFromHeaders(req)
  const mockHeader = req.headers['x-deprize-mock-country']
  const country = countryForDePrize({
    headerCountry,
    mockHeader: Array.isArray(mockHeader) ? mockHeader[0] : mockHeader,
  })
  const region = deprizeRegionFromHeaders(req)

  if (isNonProdBypassEnabled()) {
    return {
      allowed: true,
      reason: 'dev-bypass',
      country,
      region,
      connectionKind: 'clear',
    }
  }

  const ip = getClientIp(req)
  const validWallet = wallet && isHexAddress(wallet) ? wallet : null
  const [vpn, sanctions, denial] = await Promise.all([
    checkVpnOrProxy(ip),
    validWallet
      ? screenWallet(validWallet)
      : Promise.resolve({ isSanctioned: false, failed: false }),
    validWallet
      ? getWalletDenial(validWallet)
      : Promise.resolve({ denied: false, failed: false }),
  ])

  const decision = evaluateEligibility({
    country,
    region,
    wallet: wallet || null,
    isVpnOrProxy: vpn.isVpnOrProxy,
    isSanctioned: sanctions.isSanctioned,
    screeningFailed: vpn.failed || sanctions.failed || denial.failed,
    isDeniedWallet: denial.denied,
    isInsiderWallet: Boolean(validWallet && isInsiderWallet(validWallet)),
  })

  if (validWallet) {
    const observation = {
      wallet: validWallet,
      country: decision.country,
      region,
      ipHash: hashIp(ip),
      connectionKind: vpn.kind,
      eligibilityReason: decision.reason,
      surface: options.surface,
      observedAt: new Date().toISOString(),
    }
    if (shouldCreatePermanentDenial(decision.reason)) {
      const denial = await denyWallet(validWallet, decision.reason, observation)
      if (denial.created) {
        await sendComplianceAlert({
          kind: 'wallet-denied',
          wallet: validWallet,
          country: decision.country,
          connectionKind: vpn.kind,
          reason: decision.reason,
          timestamp: observation.observedAt,
        })
      }
    }
    await recordObservation(observation)
  }

  return {
    ...decision,
    region,
    connectionKind: vpn.kind,
  }
}
