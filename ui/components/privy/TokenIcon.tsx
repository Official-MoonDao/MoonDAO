import { COIN_ICONS } from 'const/icons'
import Image from 'next/image'
import styles from './Wallet.module.css'

const PICTURES: Record<string, string> = {
  ...COIN_ICONS,
  ETH: '/icons/networks/ethereum.svg',
  MATIC: '/icons/networks/polygon.svg',
}

/** The coin's picture, or its first letter. Always beside its name, so it has no label. */
export default function TokenIcon({ symbol }: { symbol: string }) {
  const src = PICTURES[symbol.toUpperCase()]
  return (
    <span className={styles.coin} aria-hidden>
      {src ? <Image src={src} width={28} height={28} alt="" /> : symbol.charAt(0).toUpperCase()}
    </span>
  )
}
