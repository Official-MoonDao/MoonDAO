import { tokensPerEth } from '@/lib/mission/tokensPerEth'
import styles from './Mission.module.css'

export default function MissionTokenExchangeRates({
  tokenSymbol,
  ruleset,
}: {
  tokenSymbol: string
  ruleset?: readonly any[]
}) {
  const rate = tokensPerEth(ruleset)
  if (rate == null) return null

  return (
    <p id="mission-token-exchange-rates" className={styles.line}>
      <span>Exchange Rate</span>
      <strong>
        {`1 ETH = ${rate.toLocaleString('en-US', { maximumFractionDigits: 2 })} `}
        {tokenSymbol ? `$${tokenSymbol}` : 'tokens'}
      </strong>
    </p>
  )
}
