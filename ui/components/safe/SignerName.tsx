import { CITIZEN_TABLE_NAMES } from 'const/config'
import { isAddress } from 'thirdweb'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { useENS } from '@/lib/utils/hooks/useENS'
import { shortAddress } from './SafeAddress'

const chainSlug = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia'

/** A signer's Citizen name, their ENS name, or the start and end of their address. */
export default function SignerName({ address }: { address: string }) {
  const { data: ens } = useENS(address)
  const { data: rows } = useTablelandQuery(
    isAddress(address)
      ? `SELECT id, name, formId FROM ${
          CITIZEN_TABLE_NAMES[chainSlug]
        } WHERE LOWER(owner) = '${address.toLowerCase()}' LIMIT 1`
      : null
  )
  return (
    <span title={address}>
      {(Array.isArray(rows) && rows[0]?.name) || ens?.name || shortAddress(address)}
    </span>
  )
}
