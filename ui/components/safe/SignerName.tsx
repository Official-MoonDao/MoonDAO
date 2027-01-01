import { CITIZEN_TABLE_NAMES } from 'const/config'
import { isAddress } from 'thirdweb'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { useENS } from '@/lib/utils/hooks/useENS'
import { shortAddress } from './SafeAddress'

const chainSlug = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia'

/**
 * A signer's Citizen or ENS name with the start and end of their address. The address always
 * shows, because anyone can take a Citizen name that looks like someone else's.
 */
export default function SignerName({ address }: { address: string }) {
  const { data: ens } = useENS(address)
  const { data: rows } = useTablelandQuery(
    isAddress(address)
      ? `SELECT id, name, formId FROM ${
          CITIZEN_TABLE_NAMES[chainSlug]
        } WHERE LOWER(owner) = '${address.toLowerCase()}' LIMIT 1`
      : null
  )
  const name = (Array.isArray(rows) && rows[0]?.name) || ens?.name
  return (
    <span title={address}>
      {name ? `${name} (${shortAddress(address)})` : shortAddress(address)}
    </span>
  )
}
