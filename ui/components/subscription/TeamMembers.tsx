import { CITIZEN_TABLE_NAMES } from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import Link from 'next/link'
import { useContext, useMemo } from 'react'
import { getRoleLabel } from '@/lib/hats/teamRoles'
import useHatNames from '@/lib/hats/useHatNames'
import useUniqueHatWearers from '@/lib/hats/useUniqueHatWearers'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import DirectoryImage from '../directory/DirectoryImage'
import styles from './TeamMembers.module.css'

type TeamMemberProps = {
  address: string
  hatIds: string[]
  hatsContract: any
  citizenNft?: any
  managerHatId?: any
}

type TeamMembersProps = {
  hatsContract: any
  citizenContract: any
  hats: any[]
  managerHatId?: any
}

type Wearer = {
  address: string
  hatIds: string[]
}

function TeamMembersLoading({ count }: { count: number }) {
  return (
    <ul className={styles.members} role="status" aria-label="Loading the team">
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className={`${styles.member}`} aria-hidden>
          <span className={styles.face} />
          <div className={styles.about}>
            <span className={styles.bone} />
            <span className={styles.bone} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function TeamMember({ address, hatIds, hatsContract, citizenNft, managerHatId }: TeamMemberProps) {
  const hatNames = useHatNames(hatsContract, hatIds)

  const metadata = citizenNft?.metadata
  // Without a Citizen profile the wallet address is the only thing that tells people apart.
  const name = metadata?.name || `${address.slice(0, 6)}…${address.slice(-4)}`
  // Label roles deterministically: the manager hat is always shown as "Manager"
  // (via getRoleLabel) even if its IPFS metadata is missing/slow, so managers are
  // never silently downgraded to a generic member label.
  const roles =
    hatNames
      ?.map((hatName: any) =>
        getRoleLabel(hatName.hatId, {
          managerHatId,
          ipfsName: hatName.name,
        })
      )
      .join(', ') || 'Team Member'

  const link = metadata?.name
    ? `/citizen/${generatePrettyLinkWithId(metadata.name, metadata?.id || citizenNft?.id)}`
    : null

  const details = (
    <>
      <span className={styles.face}>
        <DirectoryImage src={metadata?.image} name={metadata?.name || '•'} sizes="64px" />
      </span>
      <div className={styles.about}>
        <h3 className={styles.name}>{name}</h3>
        <p className={styles.role}>{roles}</p>
        {metadata?.description && <p className={styles.bio}>{metadata.description}</p>}
      </div>
    </>
  )

  // Someone without a Citizen profile has no page to open.
  return (
    <li>
      {link ? (
        <Link href={link} className={styles.member}>
          {details}
        </Link>
      ) : (
        <div className={styles.member}>{details}</div>
      )}
    </li>
  )
}

export default function TeamMembers({
  hatsContract,
  citizenContract: _citizenContract,
  hats,
  managerHatId,
}: TeamMembersProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const wearers = useUniqueHatWearers(hats)

  // A wearer with no address can't be looked up or linked. Drop those rather
  // than carrying them into the render, where they used to throw and take the
  // whole surrounding section down with them via the nearest error boundary.
  const validWearers = useMemo(
    () => (Array.isArray(wearers) ? wearers.filter((w: Wearer) => Boolean(w?.address)) : []),
    [wearers]
  )

  const ownerAddressesKey = useMemo(() => {
    if (!validWearers.length) return ''
    return validWearers
      .map((w: Wearer) => w.address.toLowerCase())
      .sort()
      .join(',')
  }, [validWearers])

  const citizenLookupStatement = useMemo(() => {
    const table = CITIZEN_TABLE_NAMES[chainSlug]
    if (!table || !ownerAddressesKey) return null

    const addresses = ownerAddressesKey.split(',').filter(Boolean)
    if (addresses.length === 0) return null

    const inList = addresses.map((a: string) => `'${a}'`).join(',')
    const blocked = [...BLOCKED_CITIZENS]
    const blockedClause = blocked.length > 0 ? ` AND id NOT IN (${blocked.join(',')})` : ''

    return `SELECT id, name, description, image, owner FROM ${table} WHERE LOWER(owner) IN (${inList})${blockedClause}`
  }, [chainSlug, ownerAddressesKey])

  const { data: citizenRows, isLoading: isLoadingCitizens } = useTablelandQuery(
    citizenLookupStatement,
    { revalidateOnFocus: false }
  )

  const citizensByOwner = useMemo(() => {
    const map = new Map<string, any>()
    for (const row of citizenRows || []) {
      if (!row?.owner) continue
      map.set(String(row.owner).toLowerCase(), citizenRowToNFT(row))
    }
    return map
  }, [citizenRows])

  if (wearers === undefined) {
    return <TeamMembersLoading count={hats?.length || 3} />
  }

  if (validWearers.length === 0) {
    return null
  }

  if (isLoadingCitizens && !citizenRows) {
    return <TeamMembersLoading count={validWearers.length} />
  }

  return (
    <ul className={styles.members}>
      {validWearers.map((w: Wearer, i: number) => (
        <TeamMember
          key={`${w.address}-wearer-${i}`}
          hatIds={w.hatIds}
          address={w.address}
          hatsContract={hatsContract}
          citizenNft={citizensByOwner.get(w.address.toLowerCase())}
          managerHatId={managerHatId}
        />
      ))}
    </ul>
  )
}
