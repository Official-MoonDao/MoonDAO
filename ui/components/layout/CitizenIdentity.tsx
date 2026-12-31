import Image from 'next/image'
import Link from 'next/link'
import type { CitizenRow } from '@/lib/citizen/citizenLookup'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { useENS } from '@/lib/utils/hooks/useENS'

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export default function CitizenIdentity({
  address,
  citizen,
  fallbackName,
}: {
  address: string
  citizen?: CitizenRow
  fallbackName?: string
}) {
  const { data: ens } = useENS(address, !citizen)
  const name = citizen?.name || ens?.name || fallbackName || shortAddress(address)
  const href = citizen
    ? `/citizen/${generatePrettyLinkWithId(citizen.name, String(citizen.id))}`
    : undefined
  const avatar = citizen?.image ? getIPFSGateway(citizen.image) : undefined
  const initial = (name || '?').slice(0, 1).toUpperCase()

  const inner = (
    <span className="flex items-center gap-2 min-w-0">
      <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full bg-white/15">
        {avatar ? (
          <Image
            src={avatar}
            alt=""
            width={28}
            height={28}
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sm font-semibold text-white">
            {initial}
          </span>
        )}
      </span>
      <span className="truncate text-base font-semibold text-white">{name}</span>
    </span>
  )

  if (href) {
    return (
      <Link
        href={href}
        className="block min-w-0 rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffce5c]"
      >
        {inner}
      </Link>
    )
  }
  return inner
}
