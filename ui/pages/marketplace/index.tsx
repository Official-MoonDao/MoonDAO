import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useContext, useMemo, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { ALL_SELLERS, filterListings, sellerOptions } from '@/lib/marketplace/browse'
import { fetchActiveListings } from '@/lib/marketplace/marketplaceTable'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectorySelect from '@/components/directory/DirectorySelect'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ListingCard from '@/components/marketplace/ListingCard'
import styles from '@/components/marketplace/Marketplace.module.css'
import type { TeamListing } from '@/components/subscription/TeamListing'

type MarketplaceProps = {
  listings: TeamListing[]
  /** The listings couldn't be read, as opposed to there being none. */
  failed?: boolean
}

export default function Marketplace({ listings, failed = false }: MarketplaceProps) {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const [search, setSearch] = useState('')
  const [seller, setSeller] = useState(ALL_SELLERS)

  const sellers = useMemo(() => sellerOptions(listings), [listings])
  const shown = useMemo(
    () => filterListings(listings, { search, seller }),
    [listings, search, seller]
  )

  useChainDefault()

  function renderItems() {
    if (failed) {
      return (
        <DirectoryEmpty
          message="The marketplace didn't load."
          action={{ label: 'Try again', onClick: () => router.reload() }}
        />
      )
    }
    if (listings.length === 0) return <DirectoryEmpty message="Nothing is for sale right now." />
    if (shown.length === 0) {
      return (
        <DirectoryEmpty
          message={`No items match "${search.trim()}".`}
          action={{
            label: 'Show all items',
            onClick: () => {
              setSearch('')
              setSeller(ALL_SELLERS)
            },
          }}
        />
      )
    }
    return (
      <div className={styles.items}>
        {shown.map((listing, i) => (
          <ListingCard key={listing.id} listing={listing} isCitizen={!!citizen} priority={i < 4} />
        ))}
      </div>
    )
  }

  return (
    <>
      <Head
        title="Marketplace"
        description="Explore the Space Acceleration Network Marketplace! Browse and buy innovative space products and services from pioneering teams driving the future of the space economy."
        image="https://ipfs.io/ipfs/QmTtEyhgwcE1xyqap4nvaXyPpMBnfskRPtnz7i1jpGnw5M"
      />

      <DirectoryShell
        title="Marketplace"
        intro="Gear, training and services from the teams in our network."
        artwork="/assets/home-print/runway-lights.webp"
        focus="50% 24%"
      >
        {listings.length > 0 && (
          <div className={directory.controls}>
            <DirectorySelect label="Seller" value={seller} onChange={setSeller} options={sellers} />
            <DirectorySearch value={search} onChange={setSearch} placeholder="Search items" />
          </div>
        )}

        <div id="marketplace-content">{renderItems()}</div>

        {!citizen && listings.length > 0 && (
          <div className={styles.join} data-cta-location="marketplace">
            <h2 className={home.title}>Citizens pay less here.</h2>
            <p>Everyone else pays 10% on top of the seller&apos;s price.</p>
            <CitizenButton href="/join">Become a Citizen</CitizenButton>
          </div>
        )}
      </DirectoryShell>

      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}

export async function getStaticProps() {
  try {
    const listings = await fetchActiveListings(DEFAULT_CHAIN_V5)

    return {
      props: { listings },
      revalidate: 60,
    }
  } catch (error) {
    console.error(error)
    // Don't let a transient failure cache an empty marketplace for a full
    // minute. Revalidate quickly so the next request can repopulate listings.
    return {
      props: { listings: [], failed: true },
      revalidate: 10,
    }
  }
}
