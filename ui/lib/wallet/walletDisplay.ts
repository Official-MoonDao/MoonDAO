const SMALLEST = 0.000001

/** A balance in words a person can read: "0.0201", "125,000" or "under 0.000001". */
export function formatBalance(value: number): string {
  if (!Number.isFinite(value) || value < 0) return ''
  if (value > 0 && value < SMALLEST) return 'under 0.000001'
  return value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 6 : 4 })
}

/** The first and last four characters after "0x". */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address
}

const WALLET_NAMES: Record<string, string> = {
  privy: 'MoonDAO wallet',
  metamask: 'MetaMask',
  coinbase_wallet: 'Coinbase Wallet',
  coinbase_smart_wallet: 'Coinbase Wallet',
  base_account: 'Base Account',
  wallet_connect: 'WalletConnect',
  okx_wallet: 'OKX Wallet',
  bybit_wallet: 'Bybit Wallet',
  universal_profile: 'Universal Profile',
}

/** "coinbase_wallet" is what the wallet library calls it. This is what a person does. */
export function walletName(type: string | undefined, reportedName?: string): string {
  if (type && WALLET_NAMES[type]) return WALLET_NAMES[type]
  if (reportedName) return reportedName
  const words = (type ?? '').replace(/_/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Wallet'
}

/** "Arbitrum One" is just "Arbitrum" everywhere else on the site. */
export function networkName(chain: { id?: number; name?: string } | undefined): string {
  return chain?.name?.replace(/ One$/, '') || (chain?.id ? `network ${chain.id}` : 'this network')
}
