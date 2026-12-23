import { queryPlaceholderRow } from './placeholderRow'
import { ownedCitizens, type PrivateProfileCaller } from './request'
import { linkDraft } from './service'
import { readProfile, type ProfileRecord } from './store'

export type OwnedPrivateCitizen = {
  tokenId: number
  wallet: string
  /** Null when the token is a placeholder with nothing stored for it. */
  record: ProfileRecord | null
}

/**
 * The caller's citizen, if its profile lives off-chain. Links a waiting signup
 * on the way, so a browser that closed right after paying heals itself on the
 * next visit.
 */
export async function findOwnPrivateCitizen(
  caller: PrivateProfileCaller
): Promise<OwnedPrivateCitizen | null> {
  for (const { tokenId, wallet } of await ownedCitizens(caller.wallets)) {
    const stored = await readProfile(tokenId)
    if (stored) return { tokenId, wallet, record: stored }
    // A leftover signup must never attach to a citizenship minted the usual way.
    if (await queryPlaceholderRow(tokenId)) {
      return { tokenId, wallet, record: await linkDraft(caller.userId, tokenId, wallet) }
    }
  }
  return null
}
