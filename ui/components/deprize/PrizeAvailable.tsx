import { fmtPrizeEth, fmtUsdFromEth } from '@/lib/deprize/format'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import p from './Prize.module.css'

/**
 * Dollar-led prize figure. Whole dollars once the pool is at least $1, so a
 * testnet pool of a few thousandths of an ETH reads as "$13" instead of
 * "0.0049 ETH". Falls back to ETH while there is no dollar price.
 */
export default function PrizeAvailable({
  eth,
  loading,
  size = 'hero',
}: {
  eth: number | undefined | null
  loading?: boolean
  size?: 'card' | 'hero'
}) {
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  const usd = fmtUsdFromEth(eth ?? undefined, ethPrice)
  const dollars = eth != null && ethPrice != null && ethPrice > 0 ? eth * ethPrice : null
  const rounded =
    dollars != null && dollars >= 1 ? `$${Math.round(dollars).toLocaleString('en-US')}` : usd
  const figure = rounded ?? (eth != null ? `${fmtPrizeEth(eth)} ETH` : '—')

  return (
    <span className={`${p.sum} ${size === 'card' ? p.sumSmall : ''}`}>
      <strong>
        {loading ? <span className={p.pulse} aria-label="Loading the prize" role="img" /> : figure}
      </strong>
      <span>Prize available</span>
    </span>
  )
}
