import Link from 'next/link'
import { formatListingPrice, ListingAvailability, isGiftListing } from '@/lib/marketplace/listing'
import type { TeamListing } from '@/components/subscription/TeamListing'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ListingPage.module.css'

type ListingPurchasePanelProps = {
  listing: TeamListing
  availability: ListingAvailability
  isCitizen: boolean
  onBuy: () => void
}

/** What it costs and the way to buy it. */
export default function ListingPurchasePanel({
  listing,
  availability,
  isCitizen,
  onBuy,
}: ListingPurchasePanelProps) {
  const price = formatListingPrice(listing, isCitizen)
  const citizenPrice = formatListingPrice(listing, true).display
  const hasMarkup = !price.isFree && !isGiftListing(listing)

  return (
    <>
      <p id="listing-price" className={styles.price}>
        {price.display}
        {hasMarkup && isCitizen && (
          <s>
            <span className="sr-only">Without citizenship </span>
            {price.full}
          </s>
        )}
        {hasMarkup && !isCitizen && (
          <Link href="/join" id="listing-savings" data-cta-location="marketplace-item">
            {citizenPrice} for Citizens
          </Link>
        )}
      </p>

      {availability.isPurchasable ? (
        <button id="listing-buy-button" type="button" onClick={onBuy} className={home.button}>
          <span>{price.isFree ? 'Get it free' : 'Buy now'}</span>
        </button>
      ) : null}
      {(!availability.isPurchasable || listing.endTime > 0) && (
        // The date follows the reader's time zone, which the server can't know.
        <p className={styles.note} suppressHydrationWarning>
          {availability.status === 'ended'
            ? 'This item is no longer for sale.'
            : availability.label.replace(/^Available/, 'On sale from')}
        </p>
      )}
    </>
  )
}
