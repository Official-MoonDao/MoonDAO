import { ReactNode } from 'react'
import { formatUnits } from 'ethers/lib/utils'
import styles from './Mission.module.css'

type PaymentBreakdownProps = {
  usdInput: string
  chainSlug: string
  defaultChainSlug: string
  layerZeroLimitExceeded: boolean
  isLoadingGasEstimate: boolean
  layerZeroFeeDisplay: { eth: string; usd: string }
  showEstimatedGas: boolean
  gasCostDisplay: { eth: string; usd: string }
  requiredEth: number
  /** When set with `nativeBalanceWei`, deficit math uses exact wei (avoids float threshold bugs). */
  requiredWei?: bigint | null
  ethUsdPrice: number
  nativeBalance?: number | null
  nativeBalanceWei?: bigint | null
  coinbaseEthReceive?: number | null
  isAdjustedForMinimum?: boolean
  coinbaseEthInsufficient?: boolean
  coinbaseTotalFees?: number
  coinbasePaymentTotal?: number
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.line}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** What the contribution costs, and how much ETH is still missing from the wallet. */
export function PaymentBreakdown({
  usdInput,
  chainSlug,
  defaultChainSlug,
  layerZeroLimitExceeded,
  isLoadingGasEstimate,
  layerZeroFeeDisplay,
  showEstimatedGas,
  gasCostDisplay,
  requiredEth,
  requiredWei = null,
  ethUsdPrice,
  nativeBalance,
  nativeBalanceWei = null,
  coinbaseEthReceive,
  isAdjustedForMinimum = false,
  coinbaseEthInsufficient = false,
  coinbaseTotalFees,
  coinbasePaymentTotal,
}: PaymentBreakdownProps) {
  const contributionUsd = parseFloat(usdInput.replace(/,/g, '')) || 0

  const hasCrossChainRow = chainSlug !== defaultChainSlug && !layerZeroLimitExceeded
  const crossChainReady =
    hasCrossChainRow && !isLoadingGasEstimate && layerZeroFeeDisplay.usd !== '0.00'
  const crossChainFeeUsd = crossChainReady ? parseFloat(layerZeroFeeDisplay.usd) || 0 : 0

  const hasGasRow = showEstimatedGas
  const gasReady = hasGasRow && !isLoadingGasEstimate && gasCostDisplay.eth !== '0.0000'
  const gasFeeUsd = gasReady ? parseFloat(gasCostDisplay.usd) || 0 : 0

  const coinbaseFeesUsd = coinbaseTotalFees ?? 0

  const totalUsd = contributionUsd + crossChainFeeUsd + gasFeeUsd + coinbaseFeesUsd

  const totalAmountPending = isLoadingGasEstimate && (hasCrossChainRow || hasGasRow)

  const showOnchainFeesDisclaimer = crossChainFeeUsd > 0 || gasFeeUsd > 0

  const nativeBal = nativeBalance ?? 0
  const useWeiFunding =
    nativeBalanceWei != null &&
    requiredWei != null &&
    nativeBalanceWei >= BigInt(0) &&
    requiredWei >= BigInt(0)
  const hasEthDeficit = useWeiFunding ? nativeBalanceWei < requiredWei : requiredEth > nativeBal

  const nativeBalEthForDisplay = useWeiFunding
    ? parseFloat(formatUnits(nativeBalanceWei.toString(), 18))
    : nativeBal

  const deficitEth =
    useWeiFunding && nativeBalanceWei < requiredWei
      ? parseFloat(formatUnits((requiredWei - nativeBalanceWei).toString(), 18))
      : Math.max(0, requiredEth - nativeBal)

  const needToPayUsd = coinbasePaymentTotal
    ? coinbasePaymentTotal.toFixed(2)
    : (deficitEth * ethUsdPrice).toFixed(2)

  const needToPayEthEstimate =
    coinbaseEthReceive != null ? coinbaseEthReceive.toFixed(8) : deficitEth.toFixed(6)

  // A fee that couldn't be read shows as a dash, never as an endless "Loading…".
  const fee = (ready: boolean, amount: string) =>
    isLoadingGasEstimate ? 'Loading…' : ready ? `~$${amount} USD` : '—'

  return (
    <div>
      <h3 className={styles.label}>What you’ll pay</h3>
      <dl className={styles.costs}>
        <Row label="Contribution">${usdInput} USD</Row>
        {hasCrossChainRow && (
          <Row label="Cross-chain fee">{fee(crossChainReady, layerZeroFeeDisplay.usd)}</Row>
        )}
        {hasGasRow && <Row label="Gas fee">{fee(gasReady, gasCostDisplay.usd)}</Row>}
        {!!coinbaseTotalFees && (
          <Row label="Coinbase fees (est.)">~${coinbaseTotalFees.toFixed(2)} USD</Row>
        )}
        <Row label="Estimated total">
          <strong>{totalAmountPending ? 'Loading…' : `~$${totalUsd.toFixed(2)} USD`}</strong>
        </Row>
        {hasEthDeficit && (
          <>
            <Row label="In your wallet">
              ${(nativeBalEthForDisplay * ethUsdPrice).toFixed(2)} (
              {nativeBalEthForDisplay.toFixed(6)} ETH)
            </Row>
            <Row label="Still to add">
              <strong>
                ${needToPayUsd} ({coinbaseEthReceive != null ? 'at least' : 'about'}{' '}
                {needToPayEthEstimate} ETH)
              </strong>
            </Row>
          </>
        )}
      </dl>
      {showOnchainFeesDisclaimer && (
        <p className={styles.fieldNote}>Network fees are not collected by MoonDAO.</p>
      )}
      {hasEthDeficit && coinbaseEthInsufficient && (
        <p className={styles.fieldNote}>
          This purchase may still leave you slightly short of what gas needs. Add a little more, or
          try again once the quote updates.
        </p>
      )}
      {isAdjustedForMinimum && (
        <p className={styles.fieldNote}>
          Adjusted to Coinbase&apos;s $2 minimum. Extra ETH can be used for future transactions.
        </p>
      )}
    </div>
  )
}
