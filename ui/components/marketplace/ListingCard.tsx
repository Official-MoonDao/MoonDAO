import Link from 'next/link'
import { sellerName } from '@/lib/marketplace/browse'
import { formatListingPrice, getListingHref } from '@/lib/marketplace/listing'
import { ownerHref } from '@/lib/project/projectOwnerId'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import type { TeamListing } from '@/components/subscription/TeamListing'
import DirectoryImage from '../directory/DirectoryImage'
import styles from './Marketplace.module.css'

type ListingCardProps = {
  listing: TeamListing
  isCitizen: boolean
  priority?: boolean
  /** Off on the seller's own page. */
  showSeller?: boolean
  /** One level below the heading above the cards. */
  heading?: 'h2' | 'h3'
}

export default function ListingCard({
  listing,
  isCitizen,
  priority,
  showSeller = true,
  heading: Heading = 'h2',
}: ListingCardProps) {
  const price = formatListingPrice(listing, isCitizen)
  const citizenPrice = formatListingPrice(listing, true).display
  const seller = ownerHref(listing.teamId, {
    teamSlug: listing.teamName ? generatePrettyLink(listing.teamName) : undefined,
    projectMDP: listing.projectMDP,
  })

  return (
    <article className={styles.item}>
      <span className={styles.photo}>
        <DirectoryImage
          src={listing.image}
          name={listing.title}
          priority={priority}
          sizes="(min-width: 1100px) 25vw, (min-width: 700px) 33vw, 50vw"
        />
      </span>
      <Heading className={styles.name}>
        <Link href={getListingHref(listing)} className={styles.itemLink}>
          {listing.title}
        </Link>
      </Heading>
      {showSeller && (
        <Link href={seller} className={styles.seller}>
          {sellerName(listing)}
        </Link>
      )}
      <p className={styles.price}>
        {price.display}
        {price.display !== price.full && (
          <s className={styles.otherPrice}>
            <span className="sr-only">Without citizenship </span>
            {price.full}
          </s>
        )}
        {price.display !== citizenPrice && (
          <span className={styles.otherPrice}>{citizenPrice} for Citizens</span>
        )}
      </p>
    </article>
  )
}
