import ERC20ABI from 'const/abis/ERC20.json'
import TeamABI from 'const/abis/Team.json'
import {
  CITIZENSHIP_GIFT_TAG,
  DAI_ADDRESSES,
  TEAM_ADDRESSES,
  MOONEY_ADDRESSES,
  USDC_ADDRESSES,
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
} from 'const/config'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendTransaction, toUnits } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import useCitizenEmail from '@/lib/citizen/useCitizenEmail'
import { walletErrorMessage } from '@/lib/deprize/walletError'
import {
  confirmPayment,
  forgetPayment,
  rememberPayment,
  unfinishedPayment,
} from '@/lib/marketplace/listingPayment'
import { FREE_ORDER_TX, postMarketplacePurchase } from '@/lib/marketplace/purchaseNotification'
import {
  computePurchasePrice,
  evaluateUsdcPurchase,
  isFreePrice,
  parseListingPrice,
  parseUsdcBalance,
} from '@/lib/marketplace/usdcListingPurchase'
import { ownerHref } from '@/lib/project/projectOwnerId'
import useOwnerNFT from '@/lib/project/useOwnerNFT'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import { TransactionRevertedError } from '@/lib/thirdweb/assertTxSucceeded'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useWalletBalance } from '@/lib/tokens/hooks/useWalletBalance'
import { truncateTokenValue } from '@/lib/utils/numbers'
import { getAccessToken, useActiveAccount } from '@/lib/wallet/hooks'
import { FundOnramp } from '@/components/onramp/FundOnramp'
import { TeamListing } from '@/components/subscription/TeamListing'
import ExpandableText from '../layout/ExpandableText'
import IPFSRenderer from '../layout/IPFSRenderer'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './BuyTeamListingModal.module.css'

const SHIPPING_FIELDS = [
  {
    key: 'streetAddress',
    label: 'Street address',
    autoComplete: 'street-address',
    missing: 'Enter the street address.',
  },
  { key: 'city', label: 'City', autoComplete: 'address-level2', missing: 'Enter the city.' },
  {
    key: 'state',
    label: 'State or region',
    autoComplete: 'address-level1',
    missing: 'Enter the state or region.',
  },
  {
    key: 'postalCode',
    label: 'Postal code',
    autoComplete: 'postal-code',
    missing: 'Enter the postal code.',
  },
  {
    key: 'country',
    label: 'Country',
    autoComplete: 'country-name',
    missing: 'Enter the country.',
  },
] as const

type BuyerField = 'email' | (typeof SHIPPING_FIELDS)[number]['key']

const EXPLORER =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet'
    ? 'https://arbiscan.io/tx/'
    : 'https://sepolia.etherscan.io/tx/'

type BuyListingModalProps = {
  selectedChain: any
  listing: TeamListing
  recipient: string | undefined | null
  setEnabled: (enabled: boolean) => void
}

export default function BuyTeamListingModal({
  selectedChain,
  listing,
  recipient,
  setEnabled,
}: BuyListingModalProps) {
  const chainSlug = getChainSlug(selectedChain)
  const { citizen } = useContext(CitizenContext)
  const account = useActiveAccount()

  // Gift-a-citizenship listing: a flat-priced ETH listing on the EB team that
  // issues a one-time free-citizen invite link to the buyer on purchase.
  const isGift = listing.tag === CITIZENSHIP_GIFT_TAG

  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI as any,
    chain: selectedChain,
  })

  const [email, setEmail] = useState<string>()
  const [shippingInfo, setShippingInfo] = useState({
    streetAddress: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
  })
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [giftLink, setGiftLink] = useState<string>()
  // The buyer paid, but the order isn't finished. Trying again must not pay again.
  const [paidHash, setPaidHash] = useState<string>()
  const hasPaid = Boolean(paidHash)
  const [fieldError, setFieldError] = useState<{ field: BuyerField; text: string }>()
  const isOpen = useRef(true)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  useEffect(() => {
    setPaidHash(unfinishedPayment(account?.address, listing.id))
  }, [account?.address, listing.id])

  const citizenEmail = useCitizenEmail(citizen)

  const currencyAddresses: any = {
    MOONEY: MOONEY_ADDRESSES[chainSlug],
    DAI: DAI_ADDRESSES[chainSlug],
    USDC: USDC_ADDRESSES[chainSlug],
  }

  const currencyDecimals: any = {
    ETH: 18,
    MOONEY: 18,
    DAI: 18,
    USDC: 6,
  }

  const currencyContract = useContract({
    address: currencyAddresses[listing.currency],
    abi: ERC20ABI as any,
    chain: selectedChain,
  })

  const numericPrice = useMemo(() => parseListingPrice(listing.price), [listing.price])
  const isFree = isFreePrice(listing.price)

  // Final USDC/ETH/etc amount the buyer will pay (includes non-citizen markup).
  const purchasePrice = useMemo(
    () =>
      computePurchasePrice({
        price: listing.price,
        isGift,
        isCitizen: !!citizen,
      }),
    [listing.price, isGift, citizen]
  )

  // USDC onramp: when a listing is priced in USDC and the wallet doesn't hold
  // enough on Arbitrum, surface the shared FundOnramp flow for the deficit.
  const isUsdcListing = listing.currency === 'USDC'
  const usdcAddress = USDC_ADDRESSES[chainSlug] as `0x${string}` | undefined
  const {
    data: usdcBalanceData,
    refetch: refetchUsdcBalance,
    isLoading: isUsdcBalanceLoading,
  } = useWalletBalance({
    client,
    address: account?.address,
    chain: selectedChain,
    tokenAddress: isUsdcListing ? usdcAddress : undefined,
  })

  const usdcBalance = useMemo(
    () => (isUsdcListing ? parseUsdcBalance(usdcBalanceData?.displayValue) : null),
    [isUsdcListing, usdcBalanceData]
  )

  const { hasEnoughUsdc, usdcDeficit } = useMemo(
    () =>
      evaluateUsdcPurchase({
        isUsdcListing,
        usdcBalance,
        purchasePrice,
      }),
    [isUsdcListing, usdcBalance, purchasePrice]
  )

  const [awaitingUsdcOnramp, setAwaitingUsdcOnramp] = useState(false)
  const autoBuyInFlightRef = useRef(false)
  const purchaseInFlightRef = useRef(false)
  const buyListingRef = useRef<(() => Promise<void>) | null>(null)

  const {
    nft: teamNFT,
    owner: listingOwner,
    projectMDP: nftProjectMDP,
  } = useOwnerNFT(listing.teamId, { includeOwner: true, teamContract })

  useEffect(() => {
    // Whatever the buyer has typed stays.
    setEmail((current) => current || citizenEmail)
  }, [citizenEmail])

  // The recipient prop comes from the parent's team-owner lookup, which can be
  // missing when the RPC is rate-limited. Fall back to the owner fetched here so
  // the Buy button isn't permanently disabled.
  const resolvedRecipient = recipient || teamNFT?.owner

  const hasValidBuyerDetails = Boolean(
    resolvedRecipient &&
      email &&
      email.trim() !== '' &&
      email.includes('@') &&
      (listing.shipping !== 'true' ||
        (shippingInfo.streetAddress.trim() !== '' &&
          shippingInfo.city.trim() !== '' &&
          shippingInfo.state.trim() !== '' &&
          shippingInfo.postalCode.trim() !== '' &&
          shippingInfo.country.trim() !== ''))
  )

  const triggerAutoPurchaseIfReady = () => {
    if (autoBuyInFlightRef.current) return
    if (hasValidBuyerDetails && buyListingRef.current) {
      autoBuyInFlightRef.current = true
      toast.success('USDC received. Completing your purchase…')
      void Promise.resolve(buyListingRef.current()).finally(() => {
        autoBuyInFlightRef.current = false
      })
    } else {
      toast.success('USDC received. Enter your details, then press Buy.')
    }
  }

  // Poll USDC after an in-app onramp so the purchase continues once funds land.
  useEffect(() => {
    if (!awaitingUsdcOnramp || !isUsdcListing) return
    if (hasEnoughUsdc) {
      setAwaitingUsdcOnramp(false)
      triggerAutoPurchaseIfReady()
      return
    }
    const id = setInterval(() => {
      refetchUsdcBalance()
    }, 6_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingUsdcOnramp, isUsdcListing, hasEnoughUsdc, refetchUsdcBalance])

  /** Says it under the field, and puts the cursor there. */
  function point(field: BuyerField, text: string) {
    setFieldError({ field, text })
    document.getElementById(`buy-${field}`)?.focus()
  }

  // The button is at the bottom of a long form, and what happened is said at the top.
  const unfinishedNotice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (paidHash && !isLoading) unfinishedNotice.current?.scrollIntoView({ block: 'nearest' })
  }, [paidHash, isLoading])

  /** The form says so itself, unless they closed it while the payment was on its way. */
  function tellIfClosed() {
    if (isOpen.current) return
    toast.error(
      'You paid, but we could not finish your order. Without reloading the page, open the listing again and press “Finish my order”. You won’t be charged twice.',
      { duration: 12000 }
    )
  }

  async function buyListing() {
    if (!account || !resolvedRecipient) return
    if (purchaseInFlightRef.current) return
    purchaseInFlightRef.current = true

    // Gifted citizenship is always the flat citizen price (no markup).
    const price = purchasePrice

    setIsLoading(true)
    let transactionHash = unfinishedPayment(account.address, listing.id)

    try {
      // Execute the transaction
      if (transactionHash) {
        // Already paid: only the order is left to finish.
      } else if (isFree) {
        transactionHash = FREE_ORDER_TX
      } else if (listing.currency === 'ETH') {
        // buy with eth
        const tx = await account?.sendTransaction({
          to: resolvedRecipient,
          value: toUnits(String(price), currencyDecimals.ETH),
          chainId: selectedChain.id,
        })
        transactionHash = tx?.transactionHash
      } else {
        // First-time card buyers on Arbitrum receive USDC with 0 ETH for gas.
        // Request a small HSM gas top-up before signing the ERC-20 transfer.
        if (isUsdcListing && selectedChain?.id === DEFAULT_CHAIN_V5.id) {
          try {
            const accessToken = await getAccessToken()
            const gasRes = await fetch('/api/marketplace/sponsor-gas', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
              },
              body: JSON.stringify({
                wallet: account.address,
                chainId: selectedChain.id,
                listingId: listing.id,
              }),
            })
            if (gasRes.ok) {
              const gasData = await gasRes.json().catch(() => ({}))
              if (gasData?.sponsored) {
                await new Promise((resolve) => setTimeout(resolve, 1500))
              }
            }
          } catch (gasErr) {
            console.warn('[BuyTeamListingModal] gas sponsorship skipped:', gasErr)
          }
        }

        // buy with erc20
        const transaction = prepareContractCall({
          contract: currencyContract,
          method: 'transfer' as string,
          params: [resolvedRecipient, toUnits(String(price), currencyDecimals[listing.currency])],
        })
        const tx = await sendTransaction({
          transaction,
          account,
        })
        transactionHash = tx?.transactionHash
      }

      if (transactionHash && transactionHash !== FREE_ORDER_TX) {
        rememberPayment(account.address, listing.id, transactionHash)
        setPaidHash(transactionHash)
        await confirmPayment({
          client,
          chain: selectedChain,
          transactionHash: transactionHash as `0x${string}`,
        })
      }

      if (transactionHash) {
        const transactionLink =
          transactionHash === FREE_ORDER_TX ? FREE_ORDER_TX : EXPLORER + transactionHash

        const shipping = Object.values(shippingInfo).join(', ')

        const accessToken = await getAccessToken()

        // The payment has already settled by this point, so the
        // notification step must never throw. `teamNFT` can be missing when its
        // lookup was rate-limited even though `resolvedRecipient` resolved from
        // the parent-provided recipient — fall back to the listing's team data
        // so a null dereference can't turn a successful purchase into a
        // "Purchase failed" toast with no vendor notification.
        const teamSlug = teamNFT?.metadata?.name
          ? generatePrettyLink(teamNFT.metadata.name)
          : listing.teamName
          ? generatePrettyLink(listing.teamName)
          : listing.teamId
        // The NFT trait is missing while metadata is loading or the MDP is absent.
        // The hook's href is `/projects` in that case, so the receipt uses the
        // listing's server-attached MDP instead.
        const projectMDP =
          nftProjectMDP === null || nftProjectMDP === undefined || nftProjectMDP === ''
            ? listing.projectMDP
            : nftProjectMDP
        const teamPath =
          listingOwner?.kind === 'project'
            ? ownerHref(listing.teamId, { projectMDP })
            : `/team/${teamSlug}`

        // Receipt mail is behind authMiddleware. The Privy token has to be a
        // Bearer header — a NextAuth cookie is not always present — or the
        // route 401s and nobody (buyer, vendor, or info@) is emailed.
        const {
          success,
          status,
          message: responseMessage,
          giftLink: returnedGiftLink,
        } = await postMarketplacePurchase({
          accessToken,
          payload: {
            address: account?.address,
            email,
            item: listing.title,
            value: price,
            originalValue: numericPrice,
            currency: listing.currency,
            decimals: currencyDecimals[listing.currency],
            quantity: 1,
            txLink: transactionLink,
            txHash: transactionHash,
            recipient: resolvedRecipient,
            isCitizen: citizen ? true : false,
            shipping,
            teamLink: `${DEPLOYED_ORIGIN}${teamPath}`,
            isGift,
            listingId: listing.id,
            teamId: listing.teamId,
          },
        })

        if (success) {
          if (!isGift || returnedGiftLink) {
            forgetPayment(account.address, listing.id)
            setPaidHash(undefined)
          }
          if (isGift && returnedGiftLink) {
            // Keep the modal open so the buyer can copy/share the gift link.
            setGiftLink(returnedGiftLink)
            toast.success(
              isOpen.current
                ? 'Purchase complete. Your gift link is ready.'
                : 'Purchase complete. Your gift link is on its way by email.',
              { duration: 10000 }
            )
            setIsLoading(false)
            return
          }
          if (isGift && !returnedGiftLink) {
            // Payment went through but the gift link was never issued. Don't
            // close with a misleading generic success: the form stays open, so
            // the buyer can ask for the link again.
            tellIfClosed()
            setIsLoading(false)
            return
          }
          toast.success(
            `${isFree ? 'Order sent' : 'Purchase complete'}. A confirmation email is on its way.`,
            { duration: 10000 }
          )
        } else {
          console.error('Purchase notification failed', responseMessage)
          if (transactionHash !== FREE_ORDER_TX) {
            // Keep the form open, so they can finish the order they paid for.
            tellIfClosed()
            setIsLoading(false)
            return
          }
          // Nothing was paid, so the form stays open to try again.
          toast.error(
            // They ordered it already, and the route says so.
            status === 409
              ? responseMessage
              : 'We could not send your order. Try again, or email info@moondao.com.',
            { duration: 10000 }
          )
          setIsLoading(false)
          return
        }
      }

      setEnabled(false)
    } catch (err: any) {
      console.error(err)
      if (err instanceof TransactionRevertedError) {
        // No money moved, so they can pay again.
        forgetPayment(account.address, listing.id)
        setPaidHash(undefined)
        toast.error(err.message)
      } else if (unfinishedPayment(account.address, listing.id)) {
        tellIfClosed()
      } else if (!String(err?.message).startsWith('user rejected transaction')) {
        toast.error(
          walletErrorMessage(
            err,
            'That did not go through. Check your wallet’s activity before you try again.'
          )
        )
      }
    } finally {
      purchaseInFlightRef.current = false
    }
    setIsLoading(false)
  }

  buyListingRef.current = buyListing

  const needsUsdc = isUsdcListing && Boolean(account?.address) && !hasEnoughUsdc && !hasPaid
  const price = isFree
    ? 'Free'
    : `${truncateTokenValue(purchasePrice, listing.currency)} ${listing.currency}`
  const busyLabel = isFree ? 'Sending…' : 'Buying…'

  return (
    <SiteDialog
      id="team-marketplace-buy-modal-backdrop"
      title={giftLink ? 'Your gift link is ready' : isFree ? 'Get a free listing' : 'Buy a listing'}
      onClose={() => setEnabled(false)}
      footer={
        giftLink ? (
          <div className={form.actions}>
            <button
              type="button"
              className={home.button}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(giftLink)
                  toast.success('Gift link copied.')
                } catch {
                  toast.error('Could not copy it. Select the link and copy it yourself.')
                }
              }}
            >
              Copy link
            </button>
            <button type="button" className={home.ghost} onClick={() => setEnabled(false)}>
              Done
            </button>
          </div>
        ) : needsUsdc ? undefined : (
          <PrivyWeb3Button
            v5
            requiredChain={DEFAULT_CHAIN_V5}
            label={
              isLoading
                ? busyLabel
                : hasPaid
                ? 'Finish my order'
                : resolvedRecipient
                ? isFree
                  ? 'Get it free'
                  : `Buy for ${price}`
                : 'Loading the seller’s details…'
            }
            loadingLabel={busyLabel}
            action={async () => {
              if (!resolvedRecipient)
                return toast.error('Still loading the seller’s details. Try again in a moment.')
              if (!email || email.trim() === '' || !email.includes('@'))
                return point('email', 'Enter a valid email address.')
              if (listing.shipping === 'true') {
                const empty = SHIPPING_FIELDS.find(({ key }) => shippingInfo[key].trim() === '')
                if (empty) return point(empty.key, empty.missing)
              }
              if (isUsdcListing && !hasEnoughUsdc && !hasPaid) {
                return toast.error('You need more USDC on Arbitrum before you can buy this.')
              }
              await buyListing()
            }}
            className="w-full"
            isDisabled={isLoading || !resolvedRecipient}
          />
        )
      }
    >
      {giftLink ? (
        <div className={form.form}>
          <p className={styles.text}>
            Send this one-time link to the person you want to give a citizenship to. They can use it
            to become a citizen for free. We’ll email it to you too, but copy it now to be safe.
          </p>
          <p className={form.notice}>{giftLink}</p>
        </div>
      ) : (
        <form
          className={form.form}
          onSubmit={(e) => {
            e.preventDefault()
          }}
        >
          {hasPaid && !isLoading && (
            <div ref={unfinishedNotice} className={form.notice} data-tone="warn" role="alert">
              <p>
                <strong>You have paid, but your order isn’t finished.</strong> Press “Finish my
                order” to try again, and don’t reload the page first. You won’t be charged twice.
              </p>
              <p>
                If it keeps failing, email <a href="mailto:info@moondao.com">info@moondao.com</a>{' '}
                with{' '}
                <a href={`${EXPLORER}${paidHash}`} target="_blank" rel="noopener noreferrer">
                  the link to your payment
                </a>
                .
              </p>
            </div>
          )}
          <div className={styles.listing}>
            {listing.image && (
              <div id="image-container" className={styles.picture}>
                <IPFSRenderer
                  src={listing.image}
                  width={240}
                  height={240}
                  alt=""
                  className="object-cover"
                  fillContainer
                />
              </div>
            )}
            <div className={styles.about}>
              <h3 className={`${home.title} ${styles.name}`}>{listing.title}</h3>
              <p id="listing-price" className={styles.price}>
                {price}
              </p>
              {!citizen && !isGift && !isFree && (
                <p className={styles.text}>This includes a 10% fee for non-citizens.</p>
              )}
            </div>
          </div>
          <ExpandableText
            className={styles.text}
            lines={4}
            buttonClassName={`${form.quiet} ${styles.more}`}
          >
            {listing.description}
          </ExpandableText>

          <div>
            <label htmlFor="buy-email" className={form.label}>
              Email
            </label>
            <input
              id="buy-email"
              type="email"
              autoComplete="email"
              className={form.field}
              placeholder="you@example.com"
              value={email ?? ''}
              onChange={(e) => {
                setEmail(e.target.value)
                setFieldError(undefined)
              }}
              aria-invalid={fieldError?.field === 'email'}
              aria-describedby={
                fieldError?.field === 'email' ? 'buy-email-error' : 'buy-email-hint'
              }
            />
            {fieldError?.field === 'email' && (
              <p id="buy-email-error" className={form.error} role="alert">
                {fieldError.text}
              </p>
            )}
            <p id="buy-email-hint" className={form.hint}>
              {isGift
                ? 'After you pay, we’ll email you a one-time link that gives someone a free citizenship.'
                : isFree
                ? 'We’ll email you a confirmation and tell the seller.'
                : 'After you pay, we’ll email you a confirmation and tell the seller.'}
            </p>
          </div>

          {listing.shipping === 'true' && (
            <fieldset className={styles.shipping}>
              <legend>Shipping address</legend>
              {SHIPPING_FIELDS.map(({ key, label, autoComplete }) => (
                <div key={key}>
                  <label htmlFor={`buy-${key}`} className={form.label}>
                    {label}
                  </label>
                  <input
                    id={`buy-${key}`}
                    type="text"
                    autoComplete={autoComplete}
                    className={form.field}
                    value={shippingInfo[key]}
                    onChange={(e) => {
                      setShippingInfo({ ...shippingInfo, [key]: e.target.value })
                      setFieldError(undefined)
                    }}
                    aria-invalid={fieldError?.field === key}
                    aria-describedby={fieldError?.field === key ? `buy-${key}-error` : undefined}
                  />
                  {fieldError?.field === key && (
                    <p id={`buy-${key}-error`} className={form.error} role="alert">
                      {fieldError.text}
                    </p>
                  )}
                </div>
              ))}
            </fieldset>
          )}

          {needsUsdc && account && (
            <div data-testid="marketplace-usdc-onramp" className={form.form}>
              <div className={form.notice} data-tone="warn" role="status">
                <p>
                  <strong>You need USDC on Arbitrum to buy this.</strong>{' '}
                  {isUsdcBalanceLoading
                    ? 'Checking how much you have…'
                    : usdcBalance == null
                    ? `We could not read your balance. This costs ${price}.`
                    : `You have ${truncateTokenValue(
                        usdcBalance,
                        'USDC'
                      )} USDC. Add ${truncateTokenValue(usdcDeficit, 'USDC')} more.`}
                </p>
                {awaitingUsdcOnramp && <p>Waiting for your USDC to arrive…</p>}
              </div>
              {usdcDeficit > 0 && (
                <FundOnramp
                  fullWidth
                  address={account.address}
                  selectedChain={DEFAULT_CHAIN_V5}
                  ethAmount={usdcDeficit}
                  asset="USDC"
                  context="marketplace"
                  coinbaseRedirectUrl={`${DEPLOYED_ORIGIN}/marketplace?onrampSuccess=true`}
                  checkBalanceSufficient={async () => {
                    const result = await refetchUsdcBalance()
                    const next = result?.data?.displayValue
                    if (next == null) return false
                    const n = Number(next)
                    return Number.isFinite(n) && n >= purchasePrice
                  }}
                  refetchBalance={async () => {
                    await refetchUsdcBalance()
                  }}
                  onBalanceSufficient={() => {
                    setAwaitingUsdcOnramp(false)
                    triggerAutoPurchaseIfReady()
                  }}
                  onCoinbaseSuccessInApp={() => {
                    setAwaitingUsdcOnramp(true)
                  }}
                  onMoonPayPurchaseSubmitted={() => {
                    setAwaitingUsdcOnramp(true)
                  }}
                />
              )}
            </div>
          )}

          {isLoading && (
            <p className={form.notice} role="status">
              Keep this page open until your {isFree ? 'order is sent' : 'payment is done'}.
            </p>
          )}
        </form>
      )}
    </SiteDialog>
  )
}
