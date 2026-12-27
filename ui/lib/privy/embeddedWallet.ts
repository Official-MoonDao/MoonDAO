type LinkedAccount = { type?: string; chainType?: string }

/**
 * True for an account that signed in with Google, email or similar and has no
 * Ethereum wallet yet. Same rule as Privy's `users-without-wallets`.
 */
export function needsEmbeddedWallet(
  user: { isGuest?: boolean; linkedAccounts?: LinkedAccount[] } | null | undefined
): boolean {
  if (!user || user.isGuest || !Array.isArray(user.linkedAccounts)) return false
  return !user.linkedAccounts.some(
    (account) => account.type === 'wallet' && account.chainType === 'ethereum'
  )
}
