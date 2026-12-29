import { ReactNode, useMemo, useState } from 'react'
import { useAssets, useTransactions } from '@/lib/dashboard/hooks'
import { knownHoldings, RawTransfer, transferRow } from '@/lib/treasury/walletActivity'
import directory from '@/components/directory/Directory.module.css'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Treasury.module.css'

const MAIN_WALLET = '0xce4a1E86a5c47CD677338f53DA22A91d85cab2c9'
const PER_PAGE = 10

function Waiting({ rows }: { rows: number }) {
  return (
    <div className={directory.waiting} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={directory.line} />
      ))}
    </div>
  )
}

function Failed({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className={styles.failed} role="status">
      <p>{children}</p>
      {onRetry && (
        <button type="button" className={home.ghost} onClick={onRetry}>
          Try again
        </button>
      )}
      <a
        className={home.link}
        href={`https://etherscan.io/address/${MAIN_WALLET}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        See it on Etherscan
      </a>
    </div>
  )
}

function Holdings() {
  const { tokens, balanceSum, isLoading, error } = useAssets()
  const rows = useMemo(() => knownHoldings(tokens), [tokens])

  if (error) return <Failed>The balance didn&apos;t load.</Failed>
  if (isLoading || !balanceSum) return <Waiting rows={6} />
  return (
    <>
      <p className={styles.total}>${balanceSum.split('.')[0]}</p>
      <p className={styles.note}>
        In the main Ethereum wallet. MOONEY and the other wallets below aren&apos;t counted.
      </p>
      <ul className={styles.list}>
        {rows.map(({ symbol, amount, value }) => (
          <li key={symbol} className={styles.holding}>
            <p className={styles.main}>
              {symbol}
              <span className={styles.amount}>{amount}</span>
            </p>
            <p className={styles.main}>{value}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

function TransfersBoard() {
  const [page, setPage] = useState(1)
  const [showSpam, setShowSpam] = useState(false)
  const { transactions, isLoading, error, retry } = useTransactions(page)
  const rows = useMemo(
    () => (transactions ?? []).map((t: RawTransfer) => transferRow(t, MAIN_WALLET)),
    [transactions]
  )
  const spamCount = rows.filter((row) => !row.known).length
  const visible = showSpam ? rows : rows.filter((row) => row.known)

  return (
    <>
      <section>
        <h2 className={styles.heading}>Transfers</h2>
        <div className={styles.leadSpace} aria-hidden />
        <p className={styles.note}>
          Tokens moved in and out of the main Ethereum wallet. Transfers of ETH itself aren&apos;t
          listed.
        </p>
        {error ? (
          <Failed onRetry={retry}>The transfers didn&apos;t load.</Failed>
        ) : !transactions ? (
          <Waiting rows={8} />
        ) : visible.length === 0 ? (
          <p className={styles.note}>No known token transfers on this page.</p>
        ) : (
          <ul className={styles.list} aria-busy={isLoading}>
            {visible.map((row: ReturnType<typeof transferRow>, i: number) => (
              <li key={row.hash + i} className={styles.row}>
                <p className={row.known ? styles.main : styles.note}>
                  {row.sent ? 'Sent' : 'Received'} {row.amount}
                </p>
                {row.known ? (
                  <a
                    className={styles.link}
                    href={`https://etherscan.io/tx/${row.hash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Details of ${row.sent ? 'sent' : 'received'} ${row.amount}`}
                  >
                    Details
                  </a>
                ) : (
                  <p className={styles.note}>Likely spam</p>
                )}
                <p className={styles.note}>{row.date}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className={styles.transfersFooter}>
        {spamCount > 0 && !error && transactions && (
          <div className={styles.spamToggle}>
            <button type="button" className={home.ghost} onClick={() => setShowSpam((on) => !on)}>
              {showSpam
                ? 'Hide likely spam'
                : `Show ${spamCount} likely spam transfer${spamCount === 1 ? '' : 's'}`}
            </button>
          </div>
        )}
        <nav className={styles.pages} aria-label="Transfers">
          <button
            type="button"
            className={home.ghost}
            disabled={page === 1 || isLoading}
            onClick={() => {
              setShowSpam(false)
              setPage(page - 1)
            }}
          >
            Newer
          </button>
          <button
            type="button"
            className={home.ghost}
            disabled={isLoading || Boolean(error) || rows.length < PER_PAGE}
            onClick={() => {
              setShowSpam(false)
              setPage(page + 1)
            }}
          >
            Older
          </button>
        </nav>
        <p className={styles.note}>
          Scammers send tokens to public wallets, hoping someone will interact with them. Those stay
          hidden until you ask to see them.
        </p>
      </div>
    </>
  )
}

export default function TreasuryPage() {
  return (
    <div className={styles.columns}>
      <section>
        <h2 className={styles.heading}>Holdings</h2>
        <Holdings />
      </section>
      <TransfersBoard />
    </div>
  )
}
