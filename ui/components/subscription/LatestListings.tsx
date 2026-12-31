import { MARKETPLACE_TABLE_NAMES } from 'const/config'
import { useContext, useEffect, useState } from 'react'
import { isOwnerActive } from '@/lib/project/isOwnerActive'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import CitizenButton from '../home/citizen/CitizenButton'
import ListingCard from '../marketplace/ListingCard'
import ProfileSection from '../profile/ProfileSection'
import type { TeamListing } from './TeamListing'
import marketplace from '../marketplace/Marketplace.module.css'
import styles from '../profile/Records.module.css'

const SHOWN = 4

/** The newest things for sale in the marketplace, at Citizen prices. */
export default function LatestListings({ teamContract }: { teamContract: any }) {
  const { selectedChain } = useContext(ChainContextV5)
  const tableName = MARKETPLACE_TABLE_NAMES[getChainSlug(selectedChain)]
  // Fixed, or the query would change every second and never stop reloading.
  const [now] = useState(() => Math.floor(Date.now() / 1000))
  const [shown, setShown] = useState<TeamListing[]>()

  const { data: listings, error } = useTablelandQuery(
    tableName
      ? `SELECT * FROM ${tableName} WHERE (startTime = 0 OR startTime <= ${now}) AND (endTime = 0 OR endTime >= ${now}) ORDER BY id DESC LIMIT 12`
      : null,
    { revalidateOnFocus: false }
  )

  useEffect(() => {
    if (!listings || !teamContract) return
    let cancelled = false
    const rows = listings as TeamListing[]
    Promise.all(
      rows.map(({ teamId }) => isOwnerActive({ teamId, kind: 'listing', teamContract, now }))
    ).then((active) => {
      if (!cancelled) setShown(rows.filter((_, index) => active[index]).slice(0, SHOWN))
    })
    return () => {
      cancelled = true
    }
  }, [listings, teamContract, now])

  return (
    <ProfileSection
      title="New in the marketplace"
      action={
        <CitizenButton href="/marketplace" variant="link">
          See all
        </CitizenButton>
      }
    >
      <div id="new-marketplace-listings-container" aria-busy={!shown && !error}>
        {shown && shown.length > 0 ? (
          <div className={marketplace.items}>
            {shown.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isCitizen
                showSeller={false}
                heading="h3"
              />
            ))}
          </div>
        ) : shown || error || !tableName ? (
          <p className={styles.meta}>
            {shown ? 'Nothing for sale right now.' : 'The marketplace couldn’t be loaded.'}
          </p>
        ) : (
          <div className={styles.waiting} />
        )}
      </div>
    </ProfileSection>
  )
}
