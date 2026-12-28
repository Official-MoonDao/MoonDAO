import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import type { NextApiRequest } from 'next'
import { getContract, readContract } from 'thirdweb'
import { isNoTokenOwnedError } from '@/lib/citizen/citizenGate'
import { getPrivyUserData } from '@/lib/privy'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'

const citizenContract = () =>
  getContract({
    client: serverClient,
    address: CITIZEN_ADDRESSES[getChainSlug(DEFAULT_CHAIN_V5)],
    abi: CitizenABI as any,
    chain: DEFAULT_CHAIN_V5,
  })

export type PrivateProfileCaller = { userId: string; wallets: string[]; emails: string[] }

/** The signed-in person, from their Privy token only. */
export async function readCaller(req: NextApiRequest): Promise<PrivateProfileCaller | null> {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null
  const user = await getPrivyUserData(token)
  if (!user?.userId) return null
  const accounts: { type?: string; address?: string; email?: string }[] =
    user.userData?.linked_accounts ?? []
  return {
    userId: user.userId,
    wallets: user.walletAddresses.map((w) => w.toLowerCase()),
    // Addresses they proved are theirs by signing in with them.
    emails: accounts
      .map(({ type, address, email }) =>
        type === 'email' ? address : type === 'google_oauth' ? email : undefined
      )
      .filter((email): email is string => Boolean(email))
      .map((email) => email.toLowerCase()),
  }
}

/** Token held by `wallet`, or null. Throws when the chain cannot be read. */
export async function ownedCitizenId(wallet: string): Promise<number | null> {
  try {
    const id = await readContract({
      contract: citizenContract(),
      method: 'getOwnedToken' as string,
      params: [wallet],
    })
    return Number(String(id))
  } catch (error) {
    if (isNoTokenOwnedError(error)) return null
    throw error
  }
}

export async function ownedCitizens(
  wallets: string[]
): Promise<{ wallet: string; tokenId: number }[]> {
  const owned = await Promise.all(
    wallets.map(async (wallet) => ({ wallet, tokenId: await ownedCitizenId(wallet) }))
  )
  return owned.filter((o): o is { wallet: string; tokenId: number } => o.tokenId !== null)
}

/** Unix seconds, 0 for a cancelled citizenship, or null when it cannot be read. */
export async function citizenExpiry(tokenId: number): Promise<number | null> {
  try {
    const expiresAt = await readContract({
      contract: citizenContract(),
      method: 'expiresAt' as string,
      params: [BigInt(tokenId)],
    })
    const seconds = Number(String(expiresAt))
    return Number.isFinite(seconds) ? seconds : null
  } catch {
    return null
  }
}
