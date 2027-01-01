import toast from 'react-hot-toast'
import { secondaryButtonClass } from '../onramp/OnrampLayout'
import { POPULAR_CRYPTO_EXCHANGES } from './popularCryptoExchanges'
import styles from '../onramp/Onramp.module.css'

interface ExchangeFundingStepsProps {
  walletAddress: string
  networkName?: string
  addressTestId: string
  copyTestId: string
}

export function ExchangeFundingSteps({
  walletAddress,
  networkName,
  addressTestId,
  copyTestId,
}: ExchangeFundingStepsProps) {
  const trimmed = walletAddress?.trim() ?? ''
  const networkHint = networkName?.trim()

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(trimmed)
      toast.success('Address copied.')
    } catch {
      toast.error('Could not copy it. Press and hold the address to copy it yourself.')
    }
  }

  return (
    <div className={styles.steps}>
      <ol>
        <li>
          Open an account on an exchange, for example{' '}
          {POPULAR_CRYPTO_EXCHANGES.map(({ label, href }, i) => (
            <span key={href}>
              {i > 0 ? ', ' : null}
              <a href={href} target="_blank" rel="noopener noreferrer">
                {label}
              </a>
            </span>
          ))}
          .
        </li>
        <li>Buy ETH there by bank transfer or card.</li>
        <li>
          Send it to the address below
          {networkHint ? `, choosing the ${networkHint} network` : ', on the same network as here'}.
        </li>
        <li>Come back here once it has arrived.</li>
      </ol>
      {trimmed && (
        <>
          <p className={styles.address} data-testid={addressTestId}>
            {trimmed}
          </p>
          <button
            type="button"
            data-testid={copyTestId}
            onClick={copyAddress}
            className={secondaryButtonClass}
          >
            Copy address
          </button>
        </>
      )}
    </div>
  )
}
