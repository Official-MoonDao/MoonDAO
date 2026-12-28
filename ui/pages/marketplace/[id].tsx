import { DEFAULT_CHAIN_V5 } from 'const/config'
import { GetStaticPaths, GetStaticProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import {
  formatListingDate,
  getListingAvailability,
  getListingShareUrl,
} from '@/lib/marketplace/listing'
import { buildListingJsonLd } from '@/lib/marketplace/listingJsonLd'
import { fetchListingById, fetchRelatedListings } from '@/lib/marketplace/marketplaceTable'
import {
  buildListingOgImageUrl,
  listingOgFieldsFrom,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from '@/lib/og/preview'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import DirectoryImage from '@/components/directory/DirectoryImage'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ShareButtons from '@/components/layout/ShareButtons'
import ListingCard from '@/components/marketplace/ListingCard'
import styles from '@/components/marketplace/ListingPage.module.css'
import ListingPurchasePanel from '@/components/marketplace/ListingPurchasePanel'
import market from '@/components/marketplace/Marketplace.module.css'
import BuyTeamListingModal from '@/components/subscription/BuyTeamListingModal'
import type { TeamListing } from '@/components/subscription/TeamListing'

type ListingTeam = {
  id: number
  name: string
  image: string
  owner: string
  href: string
}

type ListingDetailProps = {
  listing: TeamListing
  team: ListingTeam | null
  relatedListings: TeamListing[]
  /** When the page was built, so the server and browser agree on what is on sale. */
  builtAt: number
}

export default function ListingDetail({
  listing,
  team,
  relatedListings,
  builtAt,
}: ListingDetailProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const { citizen } = useContext(CitizenContext)
  useChainDefault()

  const [buyModalEnabled, setBuyModalEnabled] = useState(false)
  const [now, setNow] = useState(builtAt)
  // A sale can open or end while the page is up.
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000))
    tick()
    const timer = setInterval(tick, 60_000)
    return () => clearInterval(timer)
  }, [])

  const availability = getListingAvailability(listing, now)
  const jsonLd = buildListingJsonLd({ listing, teamName: team?.name, now: builtAt })
  const facts = [
    ['Shipping', listing.shipping === 'true' ? 'You give an address at checkout' : 'Not needed'],
    ['On sale from', formatListingDate(listing.startTime)],
    ['On sale until', formatListingDate(listing.endTime)],
    ['Payment', 'Goes straight to the seller'],
  ]

  const photo = (className: string) => (
    <div className={`${styles.photo} ${className}`}>
      <DirectoryImage
        src={listing.image}
        name={listing.title}
        priority
        sizes="(min-width: 768px) 30vw, 92vw"
      />
    </div>
  )

  return (
    <>
      <Head
        title={listing.title}
        secondaryTitle={team?.name ? `${team.name} · MoonDAO Marketplace` : 'MoonDAO Marketplace'}
        description={listing.description}
        image={buildListingOgImageUrl(listingOgFieldsFrom(listing, team?.name))}
        imageWidth={OG_IMAGE_WIDTH}
        imageHeight={OG_IMAGE_HEIGHT}
      >
        <script
          type="application/ld+json"
          key="listing-jsonld"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      </Head>
      <DirectoryShell
        title={listing.title}
        longTitle
        artwork="/assets/home-print/runway-lights.webp"
        focus="50% 24%"
        action={photo(styles.wide)}
        details={
          <div className={styles.buy}>
            {team && (
              <Link href={team.href} className={styles.seller}>
                {team.image && (
                  <Image
                    src={getIPFSGateway(team.image)}
                    alt=""
                    width={36}
                    height={36}
                    unoptimized
                  />
                )}
                {team.name}
              </Link>
            )}
            <ListingPurchasePanel
              listing={listing}
              availability={availability}
              isCitizen={Boolean(citizen)}
              onBuy={() => setBuyModalEnabled(true)}
            />
          </div>
        }
      >
        <div className={styles.columns}>
          {photo(styles.narrow)}
          <p className={styles.text}>{listing.description}</p>
          <aside className={styles.aside} aria-label="About this item">
            <dl className={styles.facts}>
              {facts.map(
                ([label, value]) =>
                  value && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd suppressHydrationWarning>{value}</dd>
                    </div>
                  )
              )}
            </dl>
            <ShareButtons
              url={getListingShareUrl(listing)}
              text={`${listing.title}${
                team?.name ? ` from ${team.name}` : ''
              } on the MoonDAO marketplace`}
            />
          </aside>
        </div>

        <section className={styles.more}>
          {relatedListings.length > 0 && (
            <>
              <h2 className={home.title}>Other items</h2>
              <div className={market.items}>
                {relatedListings.map((related) => (
                  <ListingCard
                    key={related.id}
                    listing={related}
                    isCitizen={Boolean(citizen)}
                    heading="h3"
                  />
                ))}
              </div>
            </>
          )}
          <CitizenButton href="/marketplace" variant="link">
            See the whole marketplace
          </CitizenButton>
        </section>
      </DirectoryShell>

      <NoticeFooter isFullwidth />

      {buyModalEnabled && (
        <BuyTeamListingModal
          selectedChain={selectedChain}
          listing={listing}
          recipient={team?.owner}
          setEnabled={setBuyModalEnabled}
        />
      )}
    </>
  )
}

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: [],
  fallback: 'blocking',
})

export const getStaticProps: GetStaticProps<ListingDetailProps> = async ({ params }) => {
  const chain = DEFAULT_CHAIN_V5
  const id = Number(params?.id)

  if (!Number.isInteger(id) || id < 0) {
    return { notFound: true }
  }

  try {
    const listing = await fetchListingById(chain, id)
    if (!listing) return { notFound: true, revalidate: 60 }

    // Both are best-effort: a degraded RPC should narrow the page, not 500 it.
    const [team, relatedListings] = await Promise.all([
      loadListingTeam(chain, listing.teamId),
      fetchRelatedListings(chain, listing).catch(() => [] as TeamListing[]),
    ])

    return {
      props: {
        listing,
        team,
        relatedListings,
        builtAt: Math.floor(Date.now() / 1000),
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error(`Failed to build marketplace listing page ${id}:`, error)
    // An outage is not a missing item. On a rebuild, the last good page stays up.
    throw error
  }
}

async function loadListingTeam(chain: any, teamId: number): Promise<ListingTeam | null> {
  try {
    const { loadOwnerSummary } = await import('@/lib/project/ownerSummary')
    return await loadOwnerSummary(chain, teamId, { prettyTeamLink: true })
  } catch (error) {
    console.error(`Failed to load team ${teamId} for listing page:`, error)
    return null
  }
}
