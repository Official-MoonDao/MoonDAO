import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { readContract } from 'thirdweb'
import { getListingAvailability } from '@/lib/marketplace/listing'
import { isProjectOwnerId } from '@/lib/project/projectOwnerId'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import TeamListing, { TeamListing as TeamListingType } from './TeamListing'
import TeamMarketplaceListingModal from './TeamMarketplaceListingModal'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import marketplace from '../marketplace/Marketplace.module.css'
import styles from './TeamPosts.module.css'

type TeamMarketplaceProps = {
  selectedChain: any
  marketplaceTableContract: any
  teamContract: any
  teamId: string
  isManager: boolean
  isCitizen: any
  listings?: TeamListingType[] // Optional: can be provided externally to avoid fetching
  /** Re-reads `listings` when they are provided externally. */
  onRefresh?: () => void
  /** For a place that already has its own space around it. */
  flush?: boolean
}

export default function TeamMarketplace({
  selectedChain,
  marketplaceTableContract,
  teamContract,
  teamId,
  isManager,
  isCitizen,
  listings: externalListings,
  onRefresh,
  flush = false,
}: TeamMarketplaceProps) {
  const router = useRouter()

  const [internalListings, setInternalListings] = useState<TeamListingType[]>()
  const [listingModalEnabled, setListingModalEnabled] = useState(false)
  const [queriedListingId, setQueriedListingId] = useState<number>()
  const [tableName, setTableName] = useState<string | null>(null)
  const [tableFailed, setTableFailed] = useState(false)

  const shouldFetch = !externalListings

  // Get table name from contract
  useEffect(() => {
    async function getTableName() {
      if (!marketplaceTableContract || !shouldFetch) return
      try {
        const name: any = await readContract({
          contract: marketplaceTableContract,
          method: 'getTableName' as string,
          params: [],
        })
        setTableName(name)
      } catch (error) {
        console.error('Error fetching table name:', error)
        setTableFailed(true)
      }
    }
    getTableName()
  }, [marketplaceTableContract, shouldFetch])

  // Build statement and fetch with SWR
  const statement =
    shouldFetch && tableName ? `SELECT * FROM ${tableName} WHERE teamId = ${teamId}` : null
  const { data, error, mutate } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
  })

  useEffect(() => {
    if (data) {
      setInternalListings(data)
    }
  }, [data])

  // Managers also see what isn't on sale yet or any more, so they can edit or delete it.
  const listings = (externalListings || internalListings)?.filter(
    (listing) => isManager || getListingAvailability(listing).status === 'live'
  )

  const getEntityMarketplaceListings = () => {
    if (externalListings) onRefresh?.()
    else mutate()
  }

  useEffect(() => {
    if (router.query.listing) {
      function scrollToMarketplace() {
        const teamMarketplace = document.getElementById('team-marketplace')
        if (teamMarketplace) {
          teamMarketplace.scrollIntoView({ behavior: 'smooth' })
        }
      }

      const timeout = setTimeout(scrollToMarketplace, 3000)
      setQueriedListingId(Number(router.query.listing))

      return () => clearTimeout(timeout)
    }
  }, [router.query.listing])

  const failed = !listings && (tableFailed || !!error)
  const owner = isProjectOwnerId(teamId) ? 'project' : 'team'

  return (
    <div id="team-marketplace" className={flush ? undefined : styles.padded}>
      <div className={styles.head}>
        <h2 className={home.title}>For sale</h2>
        {isManager && (
          <button type="button" className={form.small} onClick={() => setListingModalEnabled(true)}>
            Add a listing
          </button>
        )}
      </div>

      {listings?.length ? (
        <div className={marketplace.items}>
          {listings.map((listing) => (
            <TeamListing
              key={listing.id}
              selectedChain={selectedChain}
              listing={listing}
              marketplaceTableContract={marketplaceTableContract}
              teamContract={teamContract}
              editable={isManager}
              refreshListings={getEntityMarketplaceListings}
              queriedListingId={queriedListingId}
              isCitizen={isCitizen}
            />
          ))}
        </div>
      ) : (
        <p className={styles.status} role="status">
          {failed
            ? "The listings didn't load. Refresh the page to try again."
            : !listings
            ? 'Loading the listings…'
            : `This ${owner} has nothing for sale${isManager ? ' yet' : ' right now'}.`}
        </p>
      )}

      {listingModalEnabled && (
        <TeamMarketplaceListingModal
          teamId={Number(teamId)}
          refreshListings={getEntityMarketplaceListings}
          marketplaceTableContract={marketplaceTableContract}
          setEnabled={setListingModalEnabled}
        />
      )}
    </div>
  )
}
