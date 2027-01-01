import Link from 'next/link'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import {
  formatListingDate,
  formatListingPrice,
  getListingAvailability,
  getListingHref,
} from '@/lib/marketplace/listing'
import { writeProjectTable } from '@/lib/project/projectTableWrite'
import useOwnerNFT from '@/lib/project/useOwnerNFT'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import useCurrUnixTime from '@/lib/utils/hooks/useCurrUnixTime'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryImage from '../directory/DirectoryImage'
import BuyTeamListingModal from './BuyTeamListingModal'
import DeleteConfirm from './DeleteConfirm'
import TeamMarketplaceListingModal from './TeamMarketplaceListingModal'
import form from '../layout/Form.module.css'
import marketplace from '../marketplace/Marketplace.module.css'
import records from '../profile/Records.module.css'
import styles from './TeamPosts.module.css'

export type TeamListing = {
  id: number
  teamId: number
  teamName?: string
  /** Set server-side for project-owned listings. */
  projectMDP?: number
  title: string
  description: string
  image: string
  price: string
  currency: string
  startTime: number
  endTime: number
  timestamp: number
  metadata: string
  shipping: string
  tag: string
}

type TeamListingProps = {
  selectedChain: any
  listing: TeamListing | null
  teamContract: any
  marketplaceTableContract?: any
  refreshListings?: any
  editable?: boolean
  /** Still passed by NewMarketplaceListings, which is on its way out. */
  teamName?: boolean
  queriedListingId?: number
  isCitizen?: any
}

/** One item in a team's or project's own list, with what its managers can do to it. */
export default function TeamListing({
  selectedChain,
  listing,
  marketplaceTableContract,
  teamContract,
  refreshListings,
  editable,
  queriedListingId,
  isCitizen,
}: TeamListingProps) {
  const account = useActiveAccount()

  const [enabledMarketplaceListingModal, setEnabledMarketplaceListingModal] = useState(false)
  const [enabledBuyListingModal, setEnabledBuyListingModal] = useState(false)
  const [openedFor, setOpenedFor] = useState<number>()
  const [isConfirming, setIsConfirming] = useState(false)
  const [isDeletedLocally, setIsDeletedLocally] = useState(false)

  const currTime = useCurrUnixTime(60_000)

  const { nft: teamNFT, owner } = useOwnerNFT(listing ? listing.teamId : null, {
    includeOwner: true,
    teamContract,
  })

  if (!listing || isDeletedLocally) return null

  const { status, label, isPurchasable } = getListingAvailability(listing, currTime)
  if (status !== 'live' && !editable) return null

  // A link to this listing opens it once, and only while it is for sale.
  if (isPurchasable && queriedListingId === listing.id && openedFor !== listing.id) {
    setOpenedFor(listing.id)
    setEnabledBuyListingModal(true)
  }

  const price = formatListingPrice(listing, !!isCitizen)
  const citizenPrice = formatListingPrice(listing, true).display

  async function copyLink() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(`${window.location.origin}${getListingHref(listing!)}`)
      toast.success('Link copied.')
    } catch {
      toast.error("The link didn't copy. Open the listing and copy its address.")
    }
  }

  async function deleteListing() {
    if (!account) {
      toast.error('Connect your wallet first.')
      return
    }

    if (!marketplaceTableContract && owner?.kind !== 'project') {
      toast.error('The marketplace is still loading. Try again in a moment.')
      return
    }

    try {
      if (owner && owner.kind === 'project') {
        await writeProjectTable({
          table: 'marketplace',
          action: 'delete',
          projectId: owner.id,
          rowId: listing!.id,
        })
      } else {
        const transaction = prepareContractCall({
          contract: marketplaceTableContract,
          method: 'deleteFromTable' as string,
          params: [listing?.id, listing?.teamId],
        })
        await sendAndConfirmTransaction({ transaction, account })
      }
      toast.success('Listing deleted. It can take a minute to leave the marketplace.')
      setIsDeletedLocally(true)
      // Tableland takes ~20-30s to index; sync after the delay
      setTimeout(() => refreshListings(), 25000)
    } catch (err: any) {
      console.error('Delete listing error:', err)
      const reason =
        err?.message?.match(/reason: (.+)/)?.[1] ||
        err?.data?.message ||
        err?.shortMessage ||
        err?.message
      toast.error(
        safeErrorText(err) ??
          (reason
            ? `The listing wasn't deleted: ${reason}`
            : "The listing wasn't deleted. Try again.")
      )
    }
  }

  return (
    <>
      <article id="link-frame" className={marketplace.item}>
        <span className={marketplace.photo}>
          <DirectoryImage
            src={listing.image}
            name={listing.title}
            sizes="(min-width: 1100px) 25vw, (min-width: 700px) 33vw, 50vw"
          />
        </span>
        <h3 id="main-header" className={marketplace.name}>
          <Link href={getListingHref(listing)} className={marketplace.itemLink}>
            {listing.title}
          </Link>
        </h3>
        <p className={marketplace.price}>
          <span id="listing-price">{price.display}</span>
          {price.display !== price.full && (
            <s id="listing-original-price" className={marketplace.otherPrice}>
              {price.full}
            </s>
          )}
          {price.display !== citizenPrice && (
            <span id="listing-savings" className={marketplace.otherPrice}>
              {citizenPrice} for Citizens
            </span>
          )}
        </p>
        {status === 'upcoming' && (
          <p id="listing-status" className={styles.status}>
            Goes on sale {formatListingDate(listing.startTime)}
          </p>
        )}
        {status === 'ended' && (
          <p id="listing-status" className={styles.status}>
            Ended {formatListingDate(listing.endTime)}
          </p>
        )}
        {status === 'live' && listing.endTime > 0 && (
          <p id="listing-end-time" className={styles.status}>
            {label}
          </p>
        )}

        <div className={styles.itemActions}>
          {isPurchasable && (
            <button
              type="button"
              className={`${form.small} ${styles.buy}`}
              onClick={() => setEnabledBuyListingModal(true)}
            >
              {price.isFree ? 'Get it free' : 'Buy'}
              <span className="sr-only"> {listing.title}</span>
            </button>
          )}
          <div className={styles.actions}>
            <button
              id="share-listing-button"
              type="button"
              className={records.textButton}
              onClick={copyLink}
            >
              Copy link
            </button>
            {editable && (
              <>
                <button
                  id="edit-listing-button"
                  type="button"
                  className={records.textButton}
                  onClick={() => setEnabledMarketplaceListingModal(true)}
                >
                  Edit
                  <span className="sr-only"> {listing.title}</span>
                </button>
                <button
                  id="delete-listing-button"
                  type="button"
                  className={records.textButton}
                  aria-expanded={isConfirming}
                  onClick={() => setIsConfirming(!isConfirming)}
                >
                  Delete
                  <span className="sr-only"> {listing.title}</span>
                </button>
              </>
            )}
          </div>
          {isConfirming && (
            <DeleteConfirm
              id="confirm-delete-listing-button"
              text="Delete this listing? Its link stops working. You can't undo this."
              label="Delete listing"
              chain={selectedChain}
              onDelete={deleteListing}
              onKeep={() => setIsConfirming(false)}
            />
          )}
        </div>
      </article>

      {enabledMarketplaceListingModal && (
        <TeamMarketplaceListingModal
          teamId={listing.teamId}
          setEnabled={setEnabledMarketplaceListingModal}
          marketplaceTableContract={marketplaceTableContract}
          listing={listing}
          edit
          refreshListings={refreshListings}
        />
      )}
      {enabledBuyListingModal && (
        <BuyTeamListingModal
          selectedChain={selectedChain}
          listing={listing}
          recipient={teamNFT?.owner}
          setEnabled={setEnabledBuyListingModal}
        />
      )}
    </>
  )
}
