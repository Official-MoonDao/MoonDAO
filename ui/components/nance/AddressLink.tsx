import { mainnet } from 'viem/chains'
import { useENS } from '@/lib/utils/hooks/useENS'

function shortenAddress(address: string) {
  if (address.length !== 42) return address
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

function ExplorerLink({ address, label }: { address: string; label: string }) {
  return (
    <a
      href={`${mainnet.blockExplorers.default.url}/address/${address}`}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all hover:underline"
    >
      {label}
    </a>
  )
}

export function ShortAddressLink({ address }: { address: string | undefined }) {
  if (!address) return <span>Unknown address</span>
  return <ExplorerLink address={address} label={shortenAddress(address)} />
}

export function AddressLink({ address }: { address: string | undefined }) {
  const { data } = useENS(address)
  if (!address || !data?.displayName) return <ShortAddressLink address={address} />
  return <ExplorerLink address={address} label={data.displayName} />
}
