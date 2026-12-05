//server-side only
import { DEFAULT_CHAIN_V5 } from 'const/config'
import type { NextApiRequest, NextApiResponse } from 'next'
import { probeCitizen } from '@/lib/citizen/probeCitizen'
import { walletFromSession } from '@/lib/deprize/sessionWallet'
import { voterGate, type VoterGate } from './matchups'

// A confirmed Citizen stays confirmed for a few minutes, so each pick doesn't
// wait on a chain read. Only successes are remembered.
const CITIZEN_TTL_MS = 10 * 60 * 1000
const confirmed = new Map<string, number>()

/**
 * Who is voting: the wallet from the caller's verified sign-in, and only if it
 * holds an unexpired Citizen. The wallet named in the request just picks
 * between a signed-in user's own wallets; it is never trusted by itself.
 */
export async function citizenVoter(
  req: NextApiRequest,
  res: NextApiResponse,
  claimedWallet: unknown
): Promise<VoterGate> {
  const claimed = typeof claimedWallet === 'string' ? claimedWallet.trim() : ''
  const wallet = (await walletFromSession(req, res, claimed || null))?.toLowerCase() ?? null
  if (!wallet) return voterGate(null, 'none')

  const at = confirmed.get(wallet)
  if (at && Date.now() - at < CITIZEN_TTL_MS) return voterGate(wallet, 'citizen')

  const { status } = await probeCitizen(DEFAULT_CHAIN_V5, wallet)
  if (status === 'citizen') confirmed.set(wallet, Date.now())
  else confirmed.delete(wallet)
  return voterGate(wallet, status)
}
