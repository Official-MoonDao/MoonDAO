import styles from './Safe.module.css'

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

/** Which treasury a pop-up is about, with a link to it in the Safe app. */
export default function SafeAddress({ safeAddress }: { safeAddress: string }) {
  const network = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arb1' : 'sep'
  return (
    <p data-testid="safe-info">
      Treasury address{' '}
      <a
        data-testid="safe-address"
        className={styles.address}
        href={`https://app.safe.global/home?safe=${network}:${safeAddress}`}
        target="_blank"
        rel="noreferrer noopener"
      >
        {shortAddress(safeAddress)}
      </a>
    </p>
  )
}
