import { COIN_ICONS } from 'const/icons'
import Image from 'next/image'
import { formatUnits } from 'ethers/lib/utils'
import styles from './SafeBalances.module.css'

// Helper function to format balance with max 5 decimals, removing trailing zeros
function formatBalance(balance: string): string {
  const num = parseFloat(balance)
  if (isNaN(num)) return balance

  // Format to 5 decimals max, then remove trailing zeros
  const formatted = num.toFixed(5)
  // Remove trailing zeros but keep at least one digit after decimal if there are any
  return formatted.replace(/\.?0+$/, '') || '0'
}

function displayBalance(balance: string): string {
  return parseFloat(formatBalance(balance)).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 5,
  })
}

export function SafeAsset({ label, balance }: { label: string; balance: string }) {
  return (
    <div className="flex items-center justify-between p-4 bg-slate-600/20 rounded-xl hover:bg-slate-600/30 transition-colors">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-slate-700/50 flex items-center justify-center">
          <Image
            src={COIN_ICONS[label as keyof typeof COIN_ICONS] || '/coins/ETH.svg'}
            alt={label}
            width={24}
            height={24}
          />
        </div>
        <div>
          <p className="font-heading font-semibold text-white text-sm">{label}</p>
          <p className="text-xs text-slate-400">Available Balance</p>
        </div>
      </div>
      <div className="text-right">
        <p className="font-heading font-semibold text-white text-lg">{displayBalance(balance)}</p>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
    </div>
  )
}

export default function SafeBalances({
  safeBalances,
  isLoading,
}: {
  /** Undefined when they didn't load. */
  safeBalances: any
  isLoading: boolean
}) {
  if (isLoading || !Array.isArray(safeBalances) || safeBalances.length === 0) {
    return (
      <p className={styles.message} role="status">
        {isLoading
          ? 'Loading the balances…'
          : Array.isArray(safeBalances)
          ? 'It holds no tokens.'
          : "The balances didn't load. They will show here once they do."}
      </p>
    )
  }

  return (
    <ul className={styles.balances}>
      {safeBalances.map((balance: any) => {
        const symbol = balance.token?.symbol || 'ETH'
        const icon = COIN_ICONS[symbol as keyof typeof COIN_ICONS]
        return (
          <li key={balance.tokenAddress || 'native'}>
            <span className={styles.icon} aria-hidden>
              {icon ? (
                <Image src={icon} alt="" width={24} height={24} />
              ) : (
                Array.from(String(symbol))[0]
              )}
            </span>
            {symbol}
            <b>{displayBalance(formatUnits(balance.balance, balance.token?.decimals ?? 18))}</b>
          </li>
        )
      })}
    </ul>
  )
}
