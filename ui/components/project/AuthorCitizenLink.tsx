import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { loadCitizenByOwner } from '@/lib/tableland/tableNft'
import { useENS } from '@/lib/utils/hooks/useENS'
import styles from './AuthorCitizenLink.module.css'

type AuthorCitizenLinkProps = {
  authorAddress: string
  citizenContract: any
  authorName?: string | null
  compact?: boolean
  /** When false, skip the citizen lookup (show address/ENS only). */
  enabled?: boolean
}

export default function AuthorCitizenLink({
  authorAddress,
  citizenContract,
  authorName,
  compact = false,
  enabled = true,
}: AuthorCitizenLinkProps) {
  const [citizenMeta, setCitizenMeta] = useState<any>(null)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const { data: ensData } = useENS(authorAddress)
  const shortAddress = `${authorAddress.slice(0, 6)}...${authorAddress.slice(-4)}`

  useEffect(() => {
    const chain = citizenContract?.chain
    if (!enabled || !authorAddress || !chain) return
    let cancelled = false
    loadCitizenByOwner(chain, authorAddress)
      .then((nft) => {
        const name = nft?.metadata?.name
        if (cancelled || !name || name === 'Failed to load NFT metadata') return
        setCitizenMeta({ ...nft.metadata, id: String(nft.metadata.id || nft.id) })
        setAvatarFailed(false)
      })
      .catch(() => {
        // Not a citizen, or the table is unavailable.
      })
    return () => {
      cancelled = true
    }
  }, [authorAddress, citizenContract, enabled])

  const displayName: string | null = citizenMeta?.name || authorName || null
  const addressLabel = ensData?.name || shortAddress
  const avatarSrc = getIPFSGateway(
    citizenMeta?.image || `https://cdn.stamp.fyi/avatar/${authorAddress}`
  )
  const href = citizenMeta
    ? `/citizen/${generatePrettyLinkWithId(citizenMeta.name, citizenMeta.id)}`
    : undefined

  const explorerBaseUrl =
    citizenContract?.chain?.blockExplorers?.[0]?.url?.replace(/\/$/, '') || 'https://arbiscan.io'
  const explorerAddressUrl = `${explorerBaseUrl}/address/${authorAddress}`
  const linkHref = href || explorerAddressUrl
  const linkProps = href ? {} : { target: '_blank' as const, rel: 'noopener noreferrer' }

  const name = displayName || addressLabel

  return (
    <Link
      href={linkHref}
      {...linkProps}
      className={`${styles.author} ${compact ? styles.compact : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      <span className={styles.face} aria-hidden>
        {avatarFailed ? (
          (displayName || '').charAt(0).toUpperCase()
        ) : (
          <img src={avatarSrc} alt="" loading="lazy" onError={() => setAvatarFailed(true)} />
        )}
      </span>
      <span className={styles.name}>{name}</span>
    </Link>
  )
}
