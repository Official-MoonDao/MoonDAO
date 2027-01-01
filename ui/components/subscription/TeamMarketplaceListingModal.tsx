import {
  CITIZENSHIP_GIFT_TAG,
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
  EB_TEAM_ID,
  TEAM_ADDRESSES,
  DISCORD_CITIZEN_ROLE_ID,
} from 'const/config'
import Image from 'next/image'
import { useContext, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import sendDiscordMessage from '@/lib/discord/sendDiscordMessage'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { formatListingPrice } from '@/lib/marketplace/listing'
import { isFreePrice } from '@/lib/marketplace/usdcListingPurchase'
import { listingDiscordEmbed, listingOgFieldsFrom } from '@/lib/og/preview'
import { loadOwnerDisplayName } from '@/lib/project/loadOwnerDisplayName'
import { isProjectOwnerId, parseOwnerId } from '@/lib/project/projectOwnerId'
import { writeProjectTable } from '@/lib/project/projectTableWrite'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { dateToUnix, unixToDate } from '@/lib/subscription/dateField'
import cleanData from '@/lib/tableland/cleanData'
import { readTableRowId } from '@/lib/tableland/readTableRowId'
import { waitForReceipt } from '@/lib/tableland/waitForReceipt'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { renameFile } from '@/lib/utils/files'
import useCurrUnixTime from '@/lib/utils/hooks/useCurrUnixTime'
import { bytesOfString } from '@/lib/utils/strings'
import { useActiveAccount } from '@/lib/wallet/hooks'
import TeamABI from '../../const/abis/Team.json'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import FileInput from '../layout/FileInput'
import IPFSRenderer from '../layout/IPFSRenderer'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { Field, goToField, pressOnSubmit } from './TeamForm'
import { TeamListing } from './TeamListing'
import form from '../layout/Form.module.css'
import styles from './TeamForm.module.css'

type ListingData = {
  title: string
  description: string
  image: any
  price: any
  currency: string
  tag: string
  metadata: string
  shipping: string
}

const CURRENCIES = ['ETH', 'MOONEY', 'DAI', 'USDC'].map((value) => ({ value, label: value }))

/** Digits and one point. */
const toPrice = (value: string) =>
  value
    .replace(/[^0-9.]/g, '')
    .replace(/\./g, (point, at, all) => (all.indexOf('.') === at ? point : ''))

type TeamMarketplaceListingModalProps = {
  teamId: number
  setEnabled: (enabled: boolean) => void
  refreshListings: Function
  marketplaceTableContract: any
  edit?: boolean
  listing?: TeamListing
}

export default function TeamMarketplaceListingModal({
  teamId,
  setEnabled,
  refreshListings,
  marketplaceTableContract,
  edit,
  listing,
}: TeamMarketplaceListingModalProps) {
  const account = useActiveAccount()
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const citizenYearEth = usePublicYearEth('citizen')
  const [isLoading, setIsLoading] = useState(false)
  const [checked, setChecked] = useState(false)

  const [isTimed, setIsTimed] = useState(
    Boolean(listing && (listing.startTime > 0 || listing.endTime > 0))
  )
  const [startTime, setStartTime] = useState(listing?.startTime || 0)
  const [endTime, setEndTime] = useState(listing?.endTime || 0)
  const [listingData, setListingData] = useState<ListingData>(
    edit
      ? {
          title: listing?.title || '',
          description: listing?.description || '',
          image: listing?.image || '',
          price: String(listing?.price ?? ''),
          currency: listing?.currency || 'ETH',
          tag: listing?.tag || '',
          metadata: listing?.metadata || '',
          shipping: listing?.shipping || 'false',
        }
      : {
          title: '',
          description: '',
          image: '',
          price: '',
          currency: 'ETH',
          tag: '',
          metadata: '',
          shipping: 'false',
        }
  )

  // The "gift a citizenship" listing type is only available on the EB team.
  const isEBTeam = String(teamId) === EB_TEAM_ID
  const isGift = listingData.tag === CITIZENSHIP_GIFT_TAG

  const currTime = useCurrUnixTime()

  const teamContract = useContract({
    chain: selectedChain,
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
  })

  useEffect(() => {
    if (!isTimed) {
      setStartTime(0)
      setEndTime(0)
    }
  }, [isTimed])

  // One address per chosen picture, given back when it is replaced.
  const picture = useMemo(
    () =>
      listingData.image && typeof listingData.image !== 'string'
        ? URL.createObjectURL(listingData.image)
        : null,
    [listingData.image]
  )
  useEffect(() => {
    if (!picture) return
    return () => URL.revokeObjectURL(picture)
  }, [picture])

  const update = (patch: Partial<ListingData>) => setListingData((prev) => ({ ...prev, ...patch }))

  // Some old rows hold an address without a file.
  const hasPicture = !!listingData.image && !/^ipfs:\/\/(undefined)?$/.test(listingData.image)

  // In the order they appear, so the first one is where to go.
  const problems: [string, string | false][] = [
    ['listing-image-input', !hasPicture && 'Add a picture.'],
    ['listing-title-input', !listingData.title.trim() && 'Add a title.'],
    ['listing-description-input', !listingData.description.trim() && 'Add a description.'],
    [
      'listing-price-input',
      !Number.isFinite(parseFloat(listingData.price.replace(/,/g, ''))) &&
        'Add a price. Enter 0 if it is free.',
    ],
    ['listing-start-time-input', isTimed && !startTime && 'Choose a start date.'],
    [
      'listing-end-time-input',
      isTimed &&
        (!endTime
          ? 'Choose an end date.'
          : startTime >= endTime && 'Choose a date after the start date.'),
    ],
  ]
  // The same rule as the listing itself, so nobody misses a zero.
  const price = formatListingPrice(listingData, true)
  const errorFor = (id: string) =>
    (checked && problems.find(([field]) => field === id)?.[1]) || undefined

  async function announce(listingId: string | undefined, image: string) {
    try {
      const teamName = await loadOwnerDisplayName(selectedChain, String(teamId))
      const link = listingId
        ? `${DEPLOYED_ORIGIN}/marketplace/${listingId}`
        : `${DEPLOYED_ORIGIN}/marketplace`
      const fields = listingOgFieldsFrom(
        {
          title: listingData.title,
          price: listingData.price.replace(/,/g, ''),
          currency: listingData.currency,
          tag: listingData.tag,
          image,
          teamName,
        },
        teamName
      )
      sendDiscordMessage(
        'networkNotifications',
        `## [**${teamName}** has ${
          edit ? 'updated a' : 'posted a new'
        } listing ](${link}) <@&${DISCORD_CITIZEN_ROLE_ID}>`,
        [listingDiscordEmbed({ fields, summary: listingData.description, url: link, teamName })]
      )
    } catch (error) {
      console.error('Failed to send listing Discord notification:', error)
    }
  }

  /**
   * The transaction confirming doesn't mean the listing was saved: Tableland can
   * still reject the row. Announce and close only once it has been accepted.
   */
  async function finishSave(
    chainId: number,
    transactionHash: string,
    listingId: string | undefined,
    image: string
  ) {
    const result = await waitForReceipt({ chainId, transactionHash })

    if (result.status === 'rejected') {
      console.error('Tableland rejected the listing:', result.error)
      throw new Error(
        `The transaction went through, but the listing wasn't saved. Your details are still here, so you can try again. (${result.error})`
      )
    }

    if (result.status === 'saved') {
      await announce(listingId, image)
    } else {
      toast(
        'The transaction went through, but the listing is taking longer than usual to save. Check the marketplace in a few minutes before you post it again.',
        { duration: 15000 }
      )
    }

    refreshListings()
    setIsLoading(false)
    setEnabled(false)
  }

  async function save() {
    setChecked(true)
    const problem = problems.find(([, text]) => text)
    if (problem) {
      goToField(problem[0])
      return
    }

    if (!account) return toast.error('Connect your wallet first.')

    setIsLoading(true)

    const cleanedData = cleanData({
      ...listingData,
      price: listingData.price.replace(/,/g, ''),
    })

    let imageIpfsLink: any

    try {
      if (
        typeof listingData.image === 'string' &&
        listingData.image !== 'ipfs://undefined' &&
        listingData.image !== 'ipfs://'
      ) {
        imageIpfsLink = listingData.image
      } else {
        const renamedListingImage = renameFile(
          listingData.image,
          `Team#${teamId} ${cleanedData.title} Listing Image`
        )
        const { cid: imageIpfsHash } = await pinBlobOrFile(renamedListingImage)
        imageIpfsLink = `ipfs://${imageIpfsHash}`
      }
    } catch (error) {
      // `pinBlobOrFile` has said what went wrong.
      console.error('Failed to upload the listing image:', error)
      setIsLoading(false)
      return
    }

    let transaction

    try {
      if (isProjectOwnerId(teamId)) {
        const result = await writeProjectTable({
          table: 'marketplace',
          action: edit ? 'update' : 'insert',
          projectId: parseOwnerId(teamId).id,
          rowId: edit ? listing?.id : undefined,
          fields: {
            title: cleanedData.title,
            description: cleanedData.description,
            image: imageIpfsLink,
            price: cleanedData.price,
            currency: cleanedData.currency,
            startTime,
            endTime,
            timestamp: currTime,
            tag: cleanedData.tag,
            metadata: '',
            shipping: cleanedData.shipping,
          },
        })
        // The relay always writes on the app's default chain.
        await finishSave(
          DEFAULT_CHAIN_V5.id,
          result.transactionHash,
          edit ? String(listing?.id) : result.rowId,
          imageIpfsLink
        )
        return
      } else if (edit) {
        transaction = prepareContractCall({
          contract: marketplaceTableContract,
          method: 'updateTable' as string,
          params: [
            listing?.id,
            cleanedData.title,
            cleanedData.description,
            imageIpfsLink,
            teamId,
            cleanedData.price,
            cleanedData.currency,
            startTime,
            endTime,
            currTime,
            cleanedData.tag,
            '',
            cleanedData.shipping,
          ],
        })
      } else {
        transaction = prepareContractCall({
          contract: marketplaceTableContract,
          method: 'insertIntoTable' as string,
          params: [
            cleanedData.title,
            cleanedData.description,
            imageIpfsLink,
            teamId,
            cleanedData.price,
            cleanedData.currency,
            startTime,
            endTime,
            currTime,
            cleanedData.tag,
            '',
            cleanedData.shipping,
          ],
        })
      }

      const receipt: any = await sendAndConfirmTransaction({ transaction, account })

      await finishSave(
        marketplaceTableContract.chain.id,
        receipt.transactionHash,
        edit ? String(listing?.id) : readTableRowId(receipt, marketplaceTableContract.address),
        imageIpfsLink
      )
    } catch (err: any) {
      console.log(err)
      toast.error(safeErrorText(err) ?? (err?.message || "The listing wasn't saved. Try again."), {
        duration: 15000,
      })
      setIsLoading(false)
    }
  }

  const text = (id: string, key: 'title' | 'description' | 'currency') => ({
    id,
    value: listingData[key],
    error: errorFor(id),
    onChange: (value: string) => update({ [key]: value }),
  })

  return (
    <SiteDialog
      id="team-marketplace-listing-modal-backdrop"
      title={edit ? 'Edit listing' : 'Add a listing'}
      onClose={() => setEnabled(false)}
      footer={
        <>
          <PrivyWeb3Button
            id="team-listing-save"
            requiredChain={DEFAULT_CHAIN_V5}
            label={edit ? 'Save changes' : 'Post listing'}
            isDisabled={!marketplaceTableContract || !teamContract || isLoading}
            action={save}
            className={styles.full}
            loadingLabel="Saving…"
          />
          {isLoading && (
            <p className={styles.saving} role="status">
              Saving can take up to 90 seconds. Keep this window open to see whether it worked.
            </p>
          )}
        </>
      }
    >
      <form className={form.form} onSubmit={pressOnSubmit('team-listing-save')} noValidate>
        <div>
          {hasPicture && (
            <div className={styles.preview}>
              {picture ? (
                <Image src={picture} width={224} height={224} alt="" unoptimized />
              ) : (
                <IPFSRenderer src={listingData.image} height={224} width={224} alt="" />
              )}
            </div>
          )}
          <FileInput
            id="listing-image-input"
            label="Picture"
            file={listingData.image}
            setFile={(image: any) => update({ image })}
            accept="image/png, image/jpeg, image/webp, image/gif"
            acceptText="PNG, JPEG, WebP or GIF"
          />
          {errorFor('listing-image-input') && (
            <p className={form.error}>{errorFor('listing-image-input')}</p>
          )}
        </div>

        <Field {...text('listing-title-input', 'title')} label="Title" maxLength={100} />

        <Field
          {...text('listing-description-input', 'description')}
          label="Description"
          rows={6}
          maxLength={
            bytesOfString(listingData.description) >= 1024 ? listingData.description.length : 1024
          }
        />

        <div>
          <div className={form.pair}>
            <Field
              id="listing-price-input"
              label="Price"
              inputMode="decimal"
              autoComplete="off"
              value={listingData.price}
              onChange={(value) => update({ price: toPrice(value) })}
              error={errorFor('listing-price-input')}
            />
            <Field
              {...text('listing-currency-input', 'currency')}
              label="Currency"
              options={CURRENCIES}
              disabled={isGift}
            />
          </div>
          {!isGift && (
            <p className={form.hint}>
              {isFreePrice(listingData.price)
                ? 'Free for everyone. We’ll email you each order.'
                : price.isFree
                ? 'Citizens pay this price. Everyone else pays 10% more.'
                : `Citizens pay ${price.display}. Everyone else pays 10% more: ${price.full}.`}
            </p>
          )}
        </div>

        <div>
          {isEBTeam && (
            <>
              <ConditionCheckbox
                id="listing-gift-citizenship-input"
                label="This is a citizenship to give as a gift"
                agreedToCondition={isGift}
                setAgreedToCondition={(gift) =>
                  update({
                    tag: gift ? CITIZENSHIP_GIFT_TAG : '',
                    // Gift purchases are paid in ETH (citizen price) and never shipped.
                    ...(gift ? { currency: 'ETH', shipping: 'false' } : {}),
                  })
                }
              />
              {isGift && (
                <p className={form.hint}>
                  The buyer gets a one-time link that mints a free citizenship, which they can give
                  to anyone. Set the price to the standard citizen price
                  {citizenYearEth ? `: ${Number(citizenYearEth.toFixed(5))} ETH for one year` : ''}.
                </p>
              )}
            </>
          )}
          {!isGift && (
            <ConditionCheckbox
              id="listing-shipping-input"
              label="Ask the buyer for a shipping address"
              agreedToCondition={listingData.shipping === 'true'}
              setAgreedToCondition={(shipping) => update({ shipping: String(shipping) })}
            />
          )}
          <ConditionCheckbox
            id="listing-timed-input"
            label="Sell it only between two dates"
            agreedToCondition={isTimed}
            setAgreedToCondition={setIsTimed}
          />
        </div>

        {isTimed && (
          <div className={form.pair}>
            <Field
              id="listing-start-time-input"
              label="Starts"
              type="date"
              min={unixToDate(
                listing && listing.startTime > 0 ? listing.startTime : Date.now() / 1000
              )}
              value={unixToDate(startTime)}
              onChange={(value) => setStartTime(dateToUnix(value) || 0)}
              error={errorFor('listing-start-time-input')}
            />
            <Field
              id="listing-end-time-input"
              label="Ends"
              hint="It stops selling when this day starts."
              type="date"
              min={unixToDate(startTime)}
              value={unixToDate(endTime)}
              onChange={(value) => setEndTime(dateToUnix(value) || 0)}
              error={errorFor('listing-end-time-input')}
            />
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </SiteDialog>
  )
}
