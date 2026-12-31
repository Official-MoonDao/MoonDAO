import Image from 'next/image'
import {
  arbitrum,
  arbitrumSepolia,
  base,
  ethereum,
  optimismSepolia,
  polygon,
  sepolia,
  type Chain,
} from '@/lib/rpc/chains'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { networkName } from '@/lib/wallet/walletDisplay'
import form from '../layout/Form.module.css'
import styles from './Wallet.module.css'

const NETWORKS = [arbitrum, ethereum, base, polygon]
const TEST_NETWORKS = [sepolia, arbitrumSepolia, optimismSepolia]

type NetworkSelectProps = {
  id: string
  label: string
  value: Chain
  onChange: (chain: Chain) => void
}

/** Picks which network a wallet panel shows. It doesn't move the wallet itself. */
export default function NetworkSelect({ id, label, value, onChange }: NetworkSelectProps) {
  // A page can put the site on a network that isn't in these lists.
  const known = [...NETWORKS, ...TEST_NETWORKS].some((chain) => chain.id === value.id)
  const mainnets = known ? NETWORKS : [value, ...NETWORKS]
  const options = [...mainnets, ...TEST_NETWORKS]

  return (
    <div>
      <label htmlFor={id} className={form.label}>
        {label}
      </label>
      <div className={styles.network}>
        <Image
          src={`/icons/networks/${getChainSlug(value)}.svg`}
          width={22}
          height={22}
          alt=""
          aria-hidden
        />
        <select
          id={id}
          className={form.field}
          value={value.id}
          onChange={({ target }) => {
            const next = options.find((chain) => chain.id === Number(target.value))
            if (next) onChange(next)
          }}
        >
          {mainnets.map((chain) => (
            <option key={chain.id} value={chain.id}>
              {networkName(chain)}
              {chain.id === arbitrum.id ? ' (recommended)' : ''}
            </option>
          ))}
          <optgroup label="Test networks">
            {TEST_NETWORKS.map((chain) => (
              <option key={chain.id} value={chain.id}>
                {networkName(chain)}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
    </div>
  )
}
