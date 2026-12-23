import toast from 'react-hot-toast'
import { secondaryButtonClass } from '../onramp/OnrampLayout'
import { POPULAR_CRYPTO_EXCHANGES } from './popularCryptoExchanges'

const linkClass = 'text-white underline underline-offset-2 hover:text-neutral-300'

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
      toast.success('Address copied to clipboard.')
    } catch {
      toast.error('Could not copy address.')
    }
  }

  return (
    <div className="space-y-3 text-left text-sm leading-5 text-neutral-300">
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Open an account on an exchange, for example{' '}
          {POPULAR_CRYPTO_EXCHANGES.map(({ label, href }, i) => (
            <span key={href}>
              {i > 0 ? ', ' : null}
              <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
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
          <p
            className="select-all break-all rounded-xl bg-white/5 p-3 font-mono text-xs text-white"
            data-testid={addressTestId}
          >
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
