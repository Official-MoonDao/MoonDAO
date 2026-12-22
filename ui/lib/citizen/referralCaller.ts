import type { NextApiRequest } from 'next'
import { emailFromPrivyRecord } from '@/lib/citizen/referralTrial'
import { getPrivyUserData } from '@/lib/privy'

export type ReferralCaller = {
  userId: string
  /** Wallets linked to the signed-in account, lowercase. */
  wallets: string[]
  email: string | null
}

/** Who is signed in, from a verified Privy access token. */
export async function referralCallerFromToken(
  accessToken: string | null | undefined
): Promise<ReferralCaller | null> {
  if (!accessToken) return null
  const user = await getPrivyUserData(accessToken)
  if (!user) return null
  return {
    userId: user.userId,
    wallets: Array.from(new Set(user.walletAddresses.map((address) => address.toLowerCase()))),
    email: emailFromPrivyRecord(user.userData),
  }
}

export async function readReferralCaller(req: NextApiRequest): Promise<ReferralCaller | null> {
  const header = req.headers.authorization
  return referralCallerFromToken(header?.startsWith('Bearer ') ? header.slice(7) : null)
}
