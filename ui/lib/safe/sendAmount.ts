import { formatUnits, parseUnits } from 'ethers/lib/utils'

export type TreasuryBalance = {
  /** Null for ETH. */
  tokenAddress: string | null
  token: { symbol: string; decimals: number } | null
  /** In the smallest unit, as text. */
  balance: string
}

/** Names one token. Symbols can't, because anyone can send in a token called USDC. */
export function treasuryTokenKey(balance: TreasuryBalance): string {
  return balance.tokenAddress?.toLowerCase() ?? 'native'
}

/** 0 is a real answer: some tokens only come in whole numbers. */
export function treasuryTokenDecimals(balance: TreasuryBalance | undefined): number {
  return balance?.token?.decimals ?? 18
}

/** "1.5" to the whole number of smallest units a transaction takes, without rounding. */
export function toBaseUnits(amount: string, decimals: number): string {
  return parseUnits(amount, decimals).toString()
}

/** What the whole balance is, as an amount that can be typed. */
export function fullAmount(balance: TreasuryBalance): string {
  return formatUnits(balance.balance, treasuryTokenDecimals(balance)).replace(/\.0$/, '')
}

/**
 * What the amount field should hold after someone typed `value`, or null to
 * leave it as it was. Never more than the balance, if there is one.
 */
export function typedAmount(value: string, balance: TreasuryBalance | undefined): string | null {
  if (!/^\d*\.?\d*$/.test(value)) return null
  if (value === '' || value === '.') return value
  let typed
  try {
    typed = parseUnits(value, treasuryTokenDecimals(balance))
  } catch {
    // More decimals than the token has.
    return null
  }
  if (!balance || !/[1-9]/.test(balance.balance)) return value
  return typed.gt(balance.balance) ? fullAmount(balance) : value
}
