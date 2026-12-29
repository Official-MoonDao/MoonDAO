import { allowedAssets } from '../dashboard/dashboard-utils.ts/asset-config'

const GOVERNANCE_TOKENS = ['MOONEY', 'vMOONEY']

export type WalletToken = { symbol: string; balance: number; usd: number; address?: string }

/** An amount as people say it: whole numbers when large, enough digits to not read 0 when small. */
export function tokenAmount(value: number): string {
  if (!Number.isFinite(value)) return '–'
  if (value !== 0 && Math.abs(value) < 0.0001) return 'under 0.0001'
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 1 ? 2 : 4
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function dollars(value: number): string {
  if (!Number.isFinite(value)) return '–'
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}

/** A wallet address as people scan it: start and end, not the whole hex string. */
export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

/** Known tokens only, largest first. Anyone can send a wallet a fake token. */
export function knownHoldings(tokens: WalletToken[]) {
  return tokens
    .filter(({ symbol, balance }) => allowedAssets[symbol] && balance > 0)
    .sort((a, b) => b.usd - a.usd)
    .map(({ symbol, balance, usd }) => ({
      symbol,
      amount: tokenAmount(balance),
      value: GOVERNANCE_TOKENS.includes(symbol) ? 'Not counted' : dollars(usd),
    }))
}

/** A token transfer as Etherscan returns it. */
export type RawTransfer = {
  hash: string
  from: string
  value: string
  tokenDecimal: string
  tokenSymbol: string
  timeStamp: string
}

export function transferRow(transfer: RawTransfer, wallet: string) {
  const known = Boolean(allowedAssets[transfer.tokenSymbol])
  return {
    hash: transfer.hash,
    sent: transfer.from?.toLowerCase() === wallet.toLowerCase(),
    known,
    // Scam tokens put a web address in their name, so it isn't repeated here.
    amount: known
      ? `${tokenAmount(Number(transfer.value) / 10 ** Number(transfer.tokenDecimal))} ${
          transfer.tokenSymbol
        }`
      : 'an unknown token',
    date: new Date(Number(transfer.timeStamp) * 1000).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
  }
}
