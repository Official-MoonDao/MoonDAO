import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getAllChainAddresses } from '@/lib/mooney/utils/contractAddresses'
import styles from './Mooney.module.css'

export default function ContractAddresses() {
  const [copied, setCopied] = useState<string>()

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(undefined), 4000)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(address)
    } catch {
      toast.error("Couldn't copy. Select the address instead.")
    }
  }

  return (
    <ul className={styles.list}>
      {getAllChainAddresses().map(({ chain, chainName, address }) => (
        <li key={chain.id}>
          <span className={styles.name}>{chainName}</span>
          <a
            className={styles.address}
            href={`${chain.blockExplorers?.[0]?.url}/token/${address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {address}
          </a>
          <button
            type="button"
            className={styles.copy}
            aria-label={copied === address ? undefined : `Copy the ${chainName} address`}
            onClick={() => copy(address)}
          >
            {copied === address ? 'Copied' : 'Copy'}
          </button>
          <span className="sr-only" role="status">
            {copied === address && `${chainName} address copied`}
          </span>
        </li>
      ))}
    </ul>
  )
}
