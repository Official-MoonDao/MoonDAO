import { Options } from '@layerzerolabs/lz-v2-utilities'
import { waitForMessageReceived } from '@layerzerolabs/scan-client'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CROSS_CHAIN_MINT_ADDRESSES,
  CK_NETWORK_SIGNUP_FORM_ID,
  CK_NETWORK_SIGNUP_TAG_ID,
  DEFAULT_CHAIN_V5,
  IPFS_GATEWAY,
  LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID,
} from 'const/config'
import { ethers } from 'ethers'
import { useRouter } from 'next/router'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  defineChain,
  prepareContractCall,
  prepareTransaction,
  readContract,
  sendTransaction,
  waitForReceipt,
} from 'thirdweb'
import { getRpcClient } from 'thirdweb/rpc'
import {
  classifyMintError,
  classifyProfileError,
  setIsCitizen,
  trackBeginCheckout,
  trackCitizenOnrampOpened,
  trackCitizenOnrampReturned,
  trackCitizenProfileError,
  trackCitizenProfileSubmitted,
  trackCitizenSignupStep,
  type CitizenSignupStep,
  type MintType,
  type PaymentMethod,
  trackMintError,
  trackMintSuccess,
  transactionIdFromReceipt,
} from '@/lib/analytics/ga4'
import CitizenContext from '@/lib/citizen/citizen-context'
import type { CitizenProbe } from '@/lib/citizen/citizenGate'
import {
  refreshOwnProfile,
  rememberPrivateSignup,
  saveSignup,
  waitForLinkedProfile,
} from '@/lib/citizen/privateProfile/client'
import {
  citizenLabel,
  PLACEHOLDER_IMAGE_FILENAME,
  placeholderMintFields,
} from '@/lib/citizen/privateProfile/shared'
import { probeCitizen } from '@/lib/citizen/probeCitizen'
import { peekCitizenReferral, takeCitizenReferral } from '@/lib/citizen/referral'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import { ensureWalletOnChain, RECEIPT_WAIT_BLOCKS } from '@/lib/contributions/walletChain'
import useSubscribe from '@/lib/convert-kit/useSubscribe'
import useTag from '@/lib/convert-kit/useTag'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { prefillFromPrivyUser } from '@/lib/onboarding/accountPrefill'
import {
  buildCheckoutProgressView,
  clearUnresolvedCheckoutPayment,
  evaluateCheckoutBalance,
  matchesSavedDiscountPayment,
  pendingPaymentOutcome,
  readUnresolvedCheckoutPayment,
  restoredCheckoutSubstate,
  runPostMintNonCriticalTasks,
  shouldBlockRepayment,
  writeUnresolvedCheckoutPayment,
  type CheckoutProgressSubstate,
  type DiscountQuote,
  type SavedDiscountPayment,
  type UnresolvedCheckoutPayment,
} from '@/lib/onboarding/citizenCheckoutState'
import {
  submitNativeCitizenProfile,
  validateCitizenProfileInput,
} from '@/lib/onboarding/citizenProfile'
import { friendlyMintError, priceChanged, WALLET_NOT_READY } from '@/lib/onboarding/mintErrors'
import { mintClaim, reportRecoveredMint } from '@/lib/onboarding/recoveredMint'
import {
  applyGasBuffer,
  buildCitizenProfileMintFields,
  type CitizenProfileMintFields,
  DEFAULT_CITIZEN_IMAGE_PATH,
  estimateGasWithAPI,
  extractTokenIdFromReceipt,
  loadDefaultImageFile,
} from '@/lib/onboarding/shared-utils'
import { waitUntil } from '@/lib/onboarding/waitUntil'
import {
  readCitizenOnrampProvider,
  rememberCitizenOnrampProvider,
} from '@/lib/onramp/citizenOnrampProvider'
import { pendingCardAutoSwapIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import { OnrampProvider } from '@/lib/onramp/providerSelection'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { arbitrum, arbitrumSepolia, base, ethereum, sepolia } from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import {
  checkoutProfileTuple,
  citizenCheckoutMintCall,
  citizenPayment,
  heldStakeInReceipt,
  quoteMinMooneyOut,
  resolveCitizenCheckout,
  unlockedStakeFromReceipt,
  useCitizenMooneyShare,
  useCrossChainCheckoutLive,
  usePublicYearEth,
} from '@/lib/subscription/citizenCheckout'
import { rememberUnlockedCitizenshipMooney } from '@/lib/subscription/citizenshipMooneyClaim'
import { generatePrettyLinkWithId, keepNameOutOfLinks } from '@/lib/subscription/pretty-links'
import cleanData, { escapeSingleQuotes } from '@/lib/tableland/cleanData'
import { getChainSlug, v4SlugToV5Chain } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import { CitizenData } from '@/lib/typeform/citizenFormData'
import {
  base64ToFile,
  fileToBase64,
  isSerializedFile,
  renameFile,
  SerializedFile,
} from '@/lib/utils/files'
import { useClientHydrated } from '@/lib/utils/hooks/useClientHydrated'
import { useFormCache } from '@/lib/utils/hooks/useFormCache'
import { compressImageForStorage } from '@/lib/utils/images'
import { getAccessToken, useActiveAccount, useConnectWallet, useWallets } from '@/lib/wallet/hooks'
import CitizenABI from '../../const/abis/Citizen.json'
import CrossChainMinterABI from '../../const/abis/CrossChainMinter.json'

const FORM_CACHE_KEY = 'CreateCitizenCacheV1'
const DISCOUNT_PAYMENT_SESSION_KEY = 'CreateCitizen_discountPayment'
// The cache keeps the stage number older sessions and the card return read.
const CHECKOUT_STAGE = 2
// Stands in for a name nobody has typed yet. Longer than most, so the network
// fee estimate errs on the high side.
const GAS_ESTIMATE_NAME = 'A citizen with a fairly long name'
const PAY_READY_TIMEOUT_MS = 20_000
const NEW_ACCOUNT_MS = 5 * 60_000
const RECOGNISE_TIMEOUT_MS = 2_500

// lzReceive runs CitizenCheckout.mint (citizen mint + MOONEY swap): ~530k gas on Arbitrum.
const LZ_RECEIVE_GAS_LIMIT = 900000

const EMPTY_CITIZEN: CitizenData = {
  name: '',
  email: '',
  description: '',
  location: '',
  view: 'public',
  discord: '',
  website: '',
  twitter: '',
  formResponseId: '',
}

/** What a private signup asks. Both start off, and only a real yes counts. */
export type PrivateChoices = { isPublic: boolean; newsletter: boolean }
const NO_CHOICES: PrivateChoices = { isPublic: false, newsletter: false }

type CachedForm = {
  citizenData: CitizenData
  citizenImage: SerializedFile | null
  inputImage: SerializedFile | null
  croppedInputImage: SerializedFile | null
  agreedToCondition: boolean
  selectedChainSlug: string
  privateChoices?: PrivateChoices
}

/** Privy's own record of a session, readable before Privy itself has loaded. */
function hasPrivySession(): boolean {
  try {
    return Boolean(localStorage.getItem('privy:token')) || document.cookie.includes('privy-session')
  } catch {
    return false
  }
}

export type CitizenMembership = 'checking' | CitizenProbe['status']

/** Sent, but not seen on the network yet. It may still go through. */
class UnconfirmedPaymentError extends Error {
  constructor(readonly transactionHash: string, readonly cause: unknown) {
    super('Your payment was sent, but the network has not confirmed it yet.')
  }
}

/**
 * thirdweb gives up on a receipt after 100 blocks, which is 25 seconds on
 * Arbitrum. Giving up early would unlock the pay button while a payment is
 * still on its way.
 */
async function sendAndWait(
  options: Parameters<typeof sendTransaction>[0],
  onSent?: (txHash: string) => void
) {
  const sent = await sendTransaction(options)
  onSent?.(sent.transactionHash)
  const quickBlocks = sent.chain.id === arbitrum.id || sent.chain.id === arbitrumSepolia.id
  const receipt = await waitForReceipt({
    ...sent,
    ...(quickBlocks ? { maxBlocksWaitTime: RECEIPT_WAIT_BLOCKS } : {}),
  }).catch((err) => {
    throw new UnconfirmedPaymentError(sent.transactionHash, err)
  })
  if (receipt.status === 'reverted') {
    throw new Error('The network turned the payment down, so you did not pay. Try again.')
  }
  return receipt
}

// How long to wait on a payment before offering to look it up by hand.
const PENDING_PATIENCE_MS = 4 * 60_000

async function readReceiptStatus(txHash: string, chainId: number) {
  const rpc = getRpcClient({ client, chain: defineChain(chainId) }) as any
  const receipt = await rpc({ method: 'eth_getTransactionReceipt', params: [txHash] })
  return receipt?.status
}

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60
// How long the invite eligibility check may run before offering a retry.
const INVITE_CHECK_TIMEOUT_MS = 20_000

/**
 * Under transient RPC hiccups thirdweb's batched eth_call can resolve with an
 * empty/undefined body, which crashes viem's ABI decoder with a TypeError
 * ("Cannot read properties of undefined (reading 'buffer')" / Safari:
 * "undefined is not an object (evaluating 'e.buffer')"). A short retry clears
 * it — same pattern as `computeMemberVoteOutcome.readContractWithRetry`.
 */
async function readContractWithRetry<T>(
  options: { contract: any; method: string; params: any[] },
  maxRetries = 3,
  baseDelayMs = 500
): Promise<T> {
  let lastError: any
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return (await readContract(options as any)) as T
    } catch (error) {
      lastError = error
      const isRetryableDecodeError =
        error instanceof TypeError && String(error.message).includes('buffer')
      if (!isRetryableDecodeError || attempt === maxRetries - 1) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * Math.pow(2, attempt)))
    }
  }
  throw lastError
}

function getDiscountPaymentStorageKey(address: string): string {
  return `${DISCOUNT_PAYMENT_SESSION_KEY}_${address.toLowerCase()}`
}

function parseDiscountPayment(raw: string | null, address?: string): SavedDiscountPayment | null {
  if (!raw) return null
  const parsed = JSON.parse(raw)
  if (
    typeof parsed?.txHash === 'string' &&
    typeof parsed?.dueWei === 'string' &&
    typeof parsed?.address === 'string'
  ) {
    if (address && parsed.address.toLowerCase() !== address.toLowerCase()) {
      return null
    }
    return {
      token: typeof parsed.token === 'string' ? parsed.token : undefined,
      txHash: parsed.txHash,
      dueWei: parsed.dueWei,
      address: parsed.address,
    }
  }
  return null
}

function readDiscountPaymentFromSession(address?: string): SavedDiscountPayment | null {
  if (typeof window === 'undefined' || !address) return null
  try {
    const scoped = parseDiscountPayment(
      sessionStorage.getItem(getDiscountPaymentStorageKey(address)),
      address
    )
    if (scoped) return scoped
    return parseDiscountPayment(sessionStorage.getItem(DISCOUNT_PAYMENT_SESSION_KEY), address)
  } catch {
    /* ignore */
  }
  return null
}

function writeDiscountPaymentToSession(payment: SavedDiscountPayment) {
  if (typeof window === 'undefined' || !payment.address) return
  try {
    sessionStorage.setItem(getDiscountPaymentStorageKey(payment.address), JSON.stringify(payment))
  } catch {
    /* ignore */
  }
}

function clearDiscountPaymentSession(address?: string) {
  if (typeof window === 'undefined') return
  try {
    if (address) {
      sessionStorage.removeItem(getDiscountPaymentStorageKey(address))
      const legacy = parseDiscountPayment(
        sessionStorage.getItem(DISCOUNT_PAYMENT_SESSION_KEY),
        address
      )
      if (legacy) {
        sessionStorage.removeItem(DISCOUNT_PAYMENT_SESSION_KEY)
      }
      return
    }
    sessionStorage.removeItem(DISCOUNT_PAYMENT_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/** Format small ETH amounts for display without noisy trailing zeros. */
export function formatEthAmount(eth: number): string {
  if (!Number.isFinite(eth) || eth <= 0) return '0'
  if (eth >= 0.01) return eth.toFixed(4).replace(/\.?0+$/, '')
  return eth.toFixed(6).replace(/\.?0+$/, '')
}

type UseCitizenCheckoutOptions = {
  selectedChain: any
  freeMintProp?: boolean
  inviteToken?: string
  /** True while something outside this hook, such as the region check, is unsettled. */
  holdPayment?: boolean
  /**
   * Europe: the profile goes to private storage and the NFT gets a placeholder.
   * Nothing typed here may reach a contract, an RPC provider, IPFS, Kit, the
   * geocoder or Discord.
   */
  isPrivate?: boolean
  /** The country they picked when we could not detect one. */
  statedCountry?: string | null
}

/**
 * Everything behind the citizen pay button: price, eligibility, balance, card
 * funding, the mint itself, and picking a checkout back up after a reload.
 *
 * `pay()` is the only entry point for the screen. It saves the profile, waits
 * for the wallet and network to be ready, then runs `callMint`. Card funding and
 * its return trip call `callMint` directly.
 */
export function useCitizenCheckout({
  selectedChain,
  freeMintProp = false,
  inviteToken,
  holdPayment = false,
  isPrivate = false,
  statedCountry = null,
}: UseCitizenCheckoutOptions) {
  // ===== Context =====
  const router = useRouter()
  const { setSelectedChain } = useContext(ChainContextV5)
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { seedCitizen } = useContext(CitizenContext)
  const { wallets, ready: walletsReady } = useWallets()
  const { connectWallet } = useConnectWallet()
  const { authenticated, ready: privyReady, user: privyUser, logout } = usePrivyAccount()
  const isClientHydrated = useClientHydrated()

  const defaultChainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const selectedChainSlug = getChainSlug(selectedChain)
  const isTestnet = process.env.NEXT_PUBLIC_CHAIN != 'mainnet'
  const crossChainCheckoutLive = useCrossChainCheckoutLive()
  const chains = isTestnet
    ? [sepolia, arbitrumSepolia]
    : crossChainCheckoutLive
    ? [arbitrum, base, ethereum]
    : [arbitrum]
  const destinationChain = isTestnet ? sepolia : arbitrum
  const account = useActiveAccount()

  useEffect(() => {
    if (!chains.some((chain) => getChainSlug(chain) === selectedChainSlug)) {
      setSelectedChain(chains[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChainSlug])

  // Cypress has no wallet, so its specs provide an address on the window.
  const mockAddress = isClientHydrated && (window as any).__CYPRESS_MOCK_ADDRESS__
  const address: string | undefined = account?.address || mockAddress || undefined
  /** Signed in and looking at the passport and price. */
  const active = Boolean(address && (authenticated || mockAddress))

  const { setCache, clearCache, restoreCache } = useFormCache<CachedForm>(FORM_CACHE_KEY, address)
  const { getAddressFromJWT } = useOnrampJWT()
  const restoreCacheRef = useRef(restoreCache)
  restoreCacheRef.current = restoreCache
  const getCachedForm = useCallback(
    (addressOverride?: string) => restoreCacheRef.current(addressOverride),
    []
  )

  // ===== Form =====
  const [citizenData, setCitizenDataState] = useState<CitizenData>(EMPTY_CITIZEN)
  const citizenDataRef = useRef(citizenData)
  const [photo, setPhotoState] = useState<File | null>(null)
  const photoRef = useRef<File | null>(null)
  const [agreedToCondition, setAgreedToConditionState] = useState(false)
  const agreedToConditionRef = useRef(false)
  const nameTouchedRef = useRef(false)
  const savedProfileRef = useRef<{ name: string; email: string; contactId: string } | null>(null)

  // The refs move with the setters, not a render later, so saving and paying in
  // the same tick as the last keystroke uses what is on screen.
  const setCitizenData = useCallback((update: (prev: CitizenData) => CitizenData) => {
    citizenDataRef.current = update(citizenDataRef.current)
    setCitizenDataState(citizenDataRef.current)
  }, [])
  const setPhoto = useCallback((file: File | null) => {
    photoRef.current = file
    setPhotoState(file)
  }, [])
  const setAgreedToCondition = useCallback((agreed: boolean) => {
    agreedToConditionRef.current = agreed
    setAgreedToConditionState(agreed)
  }, [])
  const setName = useCallback(
    (name: string) => {
      nameTouchedRef.current = true
      setCitizenData((prev) => ({ ...prev, name }))
    },
    [setCitizenData]
  )
  const setEmail = useCallback(
    (email: string) => setCitizenData((prev) => ({ ...prev, email })),
    [setCitizenData]
  )

  const [privateChoices, setPrivateChoicesState] = useState<PrivateChoices>(NO_CHOICES)
  const privateChoicesRef = useRef(privateChoices)
  const setPrivateChoices = useCallback((choices: Partial<PrivateChoices>) => {
    privateChoicesRef.current = { ...privateChoicesRef.current, ...choices }
    setPrivateChoicesState(privateChoicesRef.current)
  }, [])

  // The only name, form id and profile text that may leave through a mint.
  const mintName = isPrivate ? placeholderMintFields().name : citizenData.name
  const mintFormId = isPrivate ? placeholderMintFields().formId : citizenData.formResponseId
  const buildMintProfile = useCallback(async (): Promise<CitizenProfileMintFields> => {
    if (isPrivate) return placeholderMintFields()
    return buildCitizenProfileMintFields(citizenData)
  }, [isPrivate, citizenData])
  /** For after the mint, when a failed location lookup must not get in the way. */
  const buildMintedProfile = useCallback(
    () =>
      buildMintProfile().catch(() => ({
        bio: cleanData(citizenData.description),
        location: '',
        discord: cleanData(citizenData.discord),
        twitter: cleanData(citizenData.twitter),
        website: cleanData(citizenData.website),
        view: citizenData.view || 'public',
      })),
    [buildMintProfile, citizenData]
  )

  /** The email that came with the sign-in. Empty for a wallet. */
  const accountEmail = useMemo(() => prefillFromPrivyUser(privyUser).email, [privyUser])

  // ===== Checkout =====
  const [isLoadingMint, setIsLoadingMint] = useState(false)
  const mintInFlightRef = useRef(false)
  const [payPending, setPayPending] = useState(false)
  const payRunningRef = useRef(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [awaitingFunds, setAwaitingFunds] = useState(false)
  const [membership, setMembership] = useState<CitizenMembership>('checking')
  const [checkoutSubstate, setCheckoutSubstate] = useState<CheckoutProgressSubstate | null>(null)
  const [activeTxHash, setActiveTxHash] = useState<string | undefined>()
  const [activeTxChainId, setActiveTxChainId] = useState<number | undefined>()
  const [unresolvedPayment, setUnresolvedPayment] = useState<UnresolvedCheckoutPayment | null>(null)
  const [isCheckingMembershipStatus, setIsCheckingMembershipStatus] = useState(false)
  const lastMintedImageRef = useRef<{ address: string; uri: string; file: File | null } | null>(
    null
  )
  const getMintedImageForAddress = useCallback((addr: string | undefined) => {
    if (!addr || !lastMintedImageRef.current) return null
    return lastMintedImageRef.current.address.toLowerCase() === addr.toLowerCase()
      ? lastMintedImageRef.current
      : null
  }, [])

  // ===== Result =====
  const [mintComplete, setMintComplete] = useState(false)
  const [mintedTokenId, setMintedTokenId] = useState<string | null>(null)
  // The exact image written on-chain, whatever the photo field holds afterwards.
  const [mintedImageFile, setMintedImageFile] = useState<File | null>(null)
  const [mintedImageUri, setMintedImageUri] = useState<string | null>(null)
  const [stakeToClaim, setStakeToClaim] = useState(false)
  // A private profile that the server had not linked to the new token yet.
  const [profileDelayed, setProfileDelayed] = useState(false)

  // ===== Card funding =====
  const [onrampModalOpen, setOnrampModalOpen] = useState(false)
  const [onrampProvider, setOnrampProvider] = useState<OnrampProvider | undefined>()
  const [requiredEthAmount, setRequiredEthAmount] = useState(0)
  const resumedCardCheckoutRef = useRef(false)

  // ===== Eligibility =====
  const [freeMint, setFreeMint] = useState(false)
  // Set for a free-trial invite. The trial mint needs a one-time approval for
  // `operator` (MoonDAO's relayer) so it can shorten the first year.
  const [trialInvite, setTrialInvite] = useState<{ days: number; operator: string } | null>(null)
  // A wallet that would mint for free, except that private signups can't yet.
  const [freeMintUnavailable, setFreeMintUnavailable] = useState(false)
  const [discountQuote, setDiscountQuote] = useState<DiscountQuote | null>(null)
  const [resolvedInviteToken, setResolvedInviteToken] = useState<string | null>(null)
  const invitePending = Boolean(inviteToken) && resolvedInviteToken !== inviteToken
  // Set when the invite eligibility check could not complete (network error,
  // timeout, rate limit, 5xx). The invite stays pending so a valid link is never
  // shown as a full-price mint, and the button offers a retry.
  const [inviteCheckError, setInviteCheckError] = useState<string | null>(null)
  const [inviteCheckNonce, setInviteCheckNonce] = useState(0)
  const retryInviteCheck = useCallback(() => {
    setInviteCheckError(null)
    setInviteCheckNonce((n) => n + 1)
  }, [])
  // Keeps a confirmed discount payment across a failed mint response so a retry
  // does not charge the recipient a second time. Also written to sessionStorage
  // so a refresh during the sponsored mint reuses the same transfer. Cleared once
  // that payment is refunded or the price quote changes.
  const discountPaymentRef = useRef<SavedDiscountPayment | null>(null)

  // An invite token is not itself a free mint; the eligibility check decides that.
  useEffect(() => {
    if (freeMintProp && !inviteToken) setFreeMint(true)
  }, [freeMintProp, inviteToken])

  // ===== Price =====
  const [estimatedGas, setEstimatedGas] = useState<bigint>(BigInt(0))
  const [isLoadingGasEstimate, setIsLoadingGasEstimate] = useState(false)
  const [renewalPriceWei, setRenewalPriceWei] = useState<bigint | null>(null)
  // The price on the button when it was pressed. Null after a reload.
  const agreedWeiRef = useRef<bigint | null>(null)
  const mooneyShare = useCitizenMooneyShare()
  const [isLoadingRenewalPrice, setIsLoadingRenewalPrice] = useState(false)

  // ===== Analytics =====
  const paidWithCardRef = useRef(false)
  const citizenCheckoutTracked = useRef(false)
  const signupStepsTracked = useRef(new Set<CitizenSignupStep>())
  const trackSignupStep = useCallback(
    (step: CitizenSignupStep, extra?: Record<string, string | number | boolean>) => {
      if (signupStepsTracked.current.has(step)) return
      signupStepsTracked.current.add(step)
      trackCitizenSignupStep(step, extra)
    },
    []
  )
  const onrampOpenTrackedRef = useRef(false)
  const onrampReturnTrackedRef = useRef(false)
  const onrampShortfallEthRef = useRef(0)
  const selectedChainSlugRef = useRef(selectedChainSlug)

  // ===== Contracts and balance =====
  const { effectiveGasPrice } = useGasPrice(selectedChain)
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[defaultChainSlug],
    abi: CitizenABI,
    chain: DEFAULT_CHAIN_V5,
  })
  const crossChainMintContract = useContract({
    address: CITIZEN_CROSS_CHAIN_MINT_ADDRESSES[selectedChainSlug],
    abi: CrossChainMinterABI,
    chain: selectedChain,
  })
  const subscribeToNetworkSignup = useSubscribe(CK_NETWORK_SIGNUP_FORM_ID)
  const tagToNetworkSignup = useTag(CK_NETWORK_SIGNUP_TAG_ID)
  const {
    nativeBalanceWei,
    walletChain,
    refetch: refetchNativeBalance,
    fetchFreshBalance,
  } = useNativeBalance()

  const LAYER_ZERO_TRANSFER_COST = useMemo(() => BigInt('3000000000000000'), [])
  const isCrossChain = useMemo(
    () => selectedChainSlug !== defaultChainSlug,
    [selectedChainSlug, defaultChainSlug]
  )

  const nativeSymbol = selectedChain?.nativeCurrency?.symbol ?? 'ETH'

  const mintCostBreakdown = useMemo(() => {
    if (freeMint) {
      // Sponsored mint: the server relayer signs and submits the mint, so the
      // user pays nothing (no citizenship fee, no network gas, no bridge fee).
      return { renewalEth: 0, gasEth: 0, bridgeEth: 0, totalEth: 0 }
    }
    const gasEth =
      estimatedGas > BigInt(0) && effectiveGasPrice && effectiveGasPrice > BigInt(0)
        ? Number(estimatedGas * effectiveGasPrice) / 1e18
        : 0
    const bridgeEth = isCrossChain ? Number(LAYER_ZERO_TRANSFER_COST) / 1e18 : 0
    const renewalEth = renewalPriceWei ? Number(ethers.utils.formatEther(renewalPriceWei)) : 0
    return {
      renewalEth,
      gasEth,
      bridgeEth,
      totalEth: renewalEth + gasEth + bridgeEth,
    }
  }, [
    freeMint,
    renewalPriceWei,
    estimatedGas,
    effectiveGasPrice,
    isCrossChain,
    LAYER_ZERO_TRANSFER_COST,
  ])

  const { data: renewalUsd, isLoading: isLoadingRenewalUsd } = useETHPrice(
    mintCostBreakdown.renewalEth,
    'ETH_TO_USD'
  )
  const publicYearEth = usePublicYearEth('citizen')
  const {
    data: publicYearUsd,
    isLoading: isLoadingPublicYearUsd,
    ethPrice: publicEthPrice,
  } = useETHPrice(publicYearEth ?? 0, 'ETH_TO_USD')
  const discountDueEth = discountQuote ? Number(ethers.utils.formatEther(discountQuote.dueWei)) : 0

  // Card once the fiat onramp is opened or the visitor returns from it.
  // Crypto otherwise. Read at event time; a later onramp does not rewrite
  // begin_checkout that already went out as crypto.
  useEffect(() => {
    if (router.isReady && router.query.onrampSuccess === 'true') {
      paidWithCardRef.current = true
    }
  }, [router.isReady, router.query.onrampSuccess])

  const showsPrice = active && (membership === 'none' || membership === 'error')

  useEffect(() => {
    if (!isClientHydrated || !router.isReady) return
    if (showsPrice) trackSignupStep('review_step')
  }, [isClientHydrated, router.isReady, showsPrice, trackSignupStep])

  const checkoutQuote = useMemo(() => {
    if (inviteToken && invitePending) return null
    let valueEth: number | null = null
    if (freeMint && !discountQuote) valueEth = 0
    else if (discountQuote) valueEth = discountDueEth
    else if (publicYearEth != null && !isLoadingPublicYearUsd) valueEth = publicYearEth
    else if (renewalPriceWei != null && !isLoadingRenewalUsd) {
      valueEth = Number(ethers.utils.formatEther(renewalPriceWei))
    }
    if (valueEth == null || !Number.isFinite(valueEth)) return null

    let valueUsd = 0
    if (valueEth > 0) {
      if (publicEthPrice) valueUsd = Math.round(valueEth * publicEthPrice)
      else if (publicYearEth && publicYearEth > 0 && publicYearUsd) {
        valueUsd = Math.round((Number(publicYearUsd) * valueEth) / publicYearEth)
      } else if (!isLoadingRenewalUsd && renewalUsd) {
        valueUsd = Math.round(Number(renewalUsd))
      } else return null
    }
    return { valueEth, valueUsd }
  }, [
    inviteToken,
    invitePending,
    freeMint,
    discountQuote,
    discountDueEth,
    publicYearEth,
    publicYearUsd,
    publicEthPrice,
    isLoadingPublicYearUsd,
    renewalPriceWei,
    renewalUsd,
    isLoadingRenewalUsd,
  ])

  // begin_checkout + Meta InitiateCheckout: once, when the price is on screen.
  useEffect(() => {
    if (!showsPrice || citizenCheckoutTracked.current || !checkoutQuote) return
    citizenCheckoutTracked.current = true
    trackBeginCheckout({
      plan: 'citizen',
      payment_method: paidWithCardRef.current ? 'card' : 'crypto',
      value_eth: checkoutQuote.valueEth,
      value: checkoutQuote.valueUsd,
    })
  }, [showsPrice, checkoutQuote])

  // ===== Saved progress =====

  const serializedPhotoRef = useRef<{ file: File; serialized: SerializedFile | null } | null>(null)
  const serializePhoto = useCallback(async () => {
    const file = photoRef.current
    if (!file) return null
    if (serializedPhotoRef.current?.file === file) return serializedPhotoRef.current.serialized
    let serialized: SerializedFile | null = null
    try {
      serialized = await fileToBase64((await compressImageForStorage(file)) as File)
    } catch {
      // A photo that cannot be saved is only missing after a reload.
    }
    serializedPhotoRef.current = { file, serialized }
    return serialized
  }, [])

  const onrampChain = discountQuote ? DEFAULT_CHAIN_V5 : selectedChain
  const onrampChainSlug = discountQuote ? defaultChainSlug : selectedChainSlug
  selectedChainSlugRef.current = onrampChainSlug

  /** Everything a reload or a trip to a payment page needs to carry on. */
  const saveProgress = useCallback(async () => {
    const citizenImage = await serializePhoto()
    setCache(
      {
        citizenData: citizenDataRef.current,
        citizenImage,
        inputImage: null,
        croppedInputImage: null,
        agreedToCondition: agreedToConditionRef.current,
        selectedChainSlug: selectedChainSlugRef.current,
        privateChoices: privateChoicesRef.current,
      },
      CHECKOUT_STAGE
    )
  }, [serializePhoto, setCache])

  const executeFreeMint = useCallback(
    async (
      imageIpfsHash: string,
      profile: CitizenProfileMintFields,
      paymentTxHash?: string,
      inviteTokenOverride?: string
    ) => {
      if (isPrivate) throw new Error('Free citizenship is not available in your region yet.')
      // Invite-sponsored mints must prove the signed-in Privy user owns this
      // wallet, so the one-time token can only be redeemed by its recipient.
      const tokenToSend = inviteToken ?? inviteTokenOverride
      const postMint = async () => {
        const accessToken = tokenToSend ? await getAccessToken() : null
        return fetch(`/api/mission/freeMint`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            address: address,
            name: mintName,
            image: `ipfs://${imageIpfsHash}`,
            bio: profile.bio,
            location: profile.location,
            discord: profile.discord,
            twitter: profile.twitter,
            website: profile.website,
            privacy: profile.view,
            formId: mintFormId,
            ...(tokenToSend ? { inviteToken: tokenToSend, accessToken } : {}),
            ...(paymentTxHash ? { paymentTxHash } : {}),
          }),
        })
      }
      let res = await postMint()
      if (res.status === 409) {
        const blocked = await res
          .clone()
          .json()
          .catch(() => null)
        if (blocked?.needsTrialApproval && blocked?.trialOperator) {
          if (!account || !citizenContract) {
            throw new Error('Connect your wallet to start your free trial.')
          }
          // The server topped up gas for this signature. It lets MoonDAO's
          // relayer shorten the free year to the trial right after the mint.
          setCheckoutSubstate('approving_trial')
          try {
            await sendAndWait({
              transaction: prepareContractCall({
                contract: citizenContract,
                method: 'setApprovalForAll' as string,
                params: [String(blocked.trialOperator), true],
              }),
              account,
            })
          } catch (approvalErr: any) {
            console.error('Trial approval failed:', approvalErr)
            throw new Error(
              /insufficient funds/i.test(String(approvalErr?.message ?? ''))
                ? 'Add a little ETH on Arbitrum for gas, then try again.'
                : 'The free-trial approval was not completed. Please try again.'
            )
          }
          setCheckoutSubstate('activating_sponsored')
          res = await postMint()
        }
      }
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Mint failed' }))
        console.error(errorData)
        if (errorData?.inviteRejected && inviteToken) {
          setFreeMint(false)
          setResolvedInviteToken(inviteToken)
          throw new Error(`${errorData.error} You can still join at the regular price.`)
        }
        if (errorData?.refunded) {
          discountPaymentRef.current = null
          clearDiscountPaymentSession(address)
          clearUnresolvedCheckoutPayment(address)
          setUnresolvedPayment(null)
        }
        if ((res.status === 409 || errorData?.refunded) && errorData?.dueWei) {
          setDiscountQuote((prev) =>
            prev
              ? {
                  ...prev,
                  dueWei: String(errorData.dueWei),
                  fullPriceWei: errorData.fullPriceWei
                    ? String(errorData.fullPriceWei)
                    : prev.fullPriceWei,
                }
              : prev
          )
        }
        const mintError: Error & { refunded?: boolean } = new Error(
          errorData.error || 'Failed to mint citizen'
        )
        if (errorData?.refunded) {
          mintError.refunded = true
        }
        throw mintError
      }
      return await res.json()
    },
    [account, address, citizenContract, mintName, mintFormId, inviteToken, isPrivate]
  )

  const executeCrossChainMint = useCallback(
    async (
      imageIpfsHash: string,
      cost: bigint,
      profile: CitizenProfileMintFields,
      onOriginConfirmed?: (txHash: string) => void,
      onSent?: (txHash: string) => void
    ) => {
      if (!account) {
        throw new Error(WALLET_NOT_READY)
      }

      const MSG_VALUE = cost

      const _options = Options.newOptions().addExecutorLzReceiveOption(
        LZ_RECEIVE_GAS_LIMIT,
        MSG_VALUE
      )

      const transaction = await prepareContractCall({
        contract: crossChainMintContract,
        method: 'crossChainMint' as string,
        params: [
          LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[selectedChainSlug].toString(),
          _options.toHex(),
          address,
          // Escape single quotes so an apostrophe (e.g. "Brazil's") can't produce
          // malformed SQL the Tableland validator silently rejects. `location` is
          // already escaped upstream (resolveLocationField -> cleanData) and
          // `view` is a fixed enum, so neither needs re-escaping here.
          escapeSingleQuotes(mintName),
          escapeSingleQuotes(profile.bio),
          `ipfs://${imageIpfsHash}`,
          profile.location,
          escapeSingleQuotes(profile.discord),
          escapeSingleQuotes(profile.twitter),
          escapeSingleQuotes(profile.website),
          profile.view,
          escapeSingleQuotes(mintFormId),
        ],
        value: MSG_VALUE + LAYER_ZERO_TRANSFER_COST,
      })
      const originReceipt: any = await sendAndWait({ transaction, account }, onSent)
      if (originReceipt?.transactionHash) {
        onOriginConfirmed?.(originReceipt.transactionHash)
      }
      const message = await waitForMessageReceived(
        isTestnet ? 19999 : 1,
        originReceipt.transactionHash
      )
      const receipt = await waitForReceipt({
        client: client,
        chain: destinationChain,
        transactionHash: message.dstTxHash as `0x${string}`,
      })
      return {
        receipt,
        memberWei:
          originReceipt.status === 'success' && transactionIdFromReceipt(originReceipt)
            ? MSG_VALUE
            : undefined,
      }
    },
    [
      account,
      crossChainMintContract,
      selectedChainSlug,
      address,
      mintName,
      mintFormId,
      LAYER_ZERO_TRANSFER_COST,
      isTestnet,
      destinationChain,
    ]
  )

  const executeDirectMint = useCallback(
    async (
      imageIpfsHash: string,
      cost: bigint,
      expectedWei: bigint,
      profile: CitizenProfileMintFields,
      onPaymentConfirmed?: (txHash: string) => void,
      onSent?: (txHash: string) => void
    ) => {
      if (!account) {
        throw new Error(WALLET_NOT_READY)
      }

      const treasury = BigInt(cost)
      const checkout = await resolveCitizenCheckout(selectedChain)
      const { total: pay, mooney } = await citizenPayment(selectedChain, {
        wallet: address ?? account.address,
        treasuryWei: treasury,
      })
      if (pay !== expectedWei) {
        setRenewalPriceWei(pay)
        throw new Error(priceChanged(pay))
      }
      const profileTuple = checkoutProfileTuple({
        to: address ?? account.address,
        // Escape single quotes so an apostrophe (e.g. "Brazil's") can't produce
        // malformed SQL the Tableland validator silently rejects. `location` is
        // already escaped upstream (resolveLocationField -> cleanData) and
        // `view` is a fixed enum, so neither needs re-escaping here.
        name: escapeSingleQuotes(mintName),
        bio: escapeSingleQuotes(profile.bio),
        image: `ipfs://${imageIpfsHash}`,
        location: profile.location,
        discord: escapeSingleQuotes(profile.discord),
        twitter: escapeSingleQuotes(profile.twitter),
        website: escapeSingleQuotes(profile.website),
        viewData: profile.view,
        formId: escapeSingleQuotes(mintFormId),
      })
      const referrer = checkout && checkout.version > 1 ? peekCitizenReferral(address) : undefined
      let swapWei = mooney
      // V2 pays the referrer from the MOONEY quarter, so the slippage floor is
      // quoted on the smaller swap. If the contract rejects the referrer (not a
      // citizen), the swap only gets bigger and the floor still holds. V3 pays
      // the referrer separately and always swaps the full amount.
      if (referrer && checkout?.version === 2) {
        swapWei -= (pay * checkout.referralWei) / checkout.yearWei
      }
      const minMooneyOut =
        checkout && swapWei > BigInt(0)
          ? await quoteMinMooneyOut(selectedChain, checkout, swapWei)
          : BigInt(1)
      const transaction = checkout
        ? await prepareContractCall({
            contract: checkout.contract,
            ...citizenCheckoutMintCall(checkout, profileTuple, minMooneyOut, referrer),
            value: pay,
          })
        : await prepareContractCall({
            contract: citizenContract,
            method: 'mintTo' as string,
            params: profileTuple,
            value: treasury,
          })

      const receipt = await sendAndWait({ transaction, account }, onSent)
      if (receipt?.transactionHash) {
        onPaymentConfirmed?.(receipt.transactionHash)
      }
      const unlocked = unlockedStakeFromReceipt(receipt)
      if (unlocked && unlocked > BigInt(0)) {
        if (address) rememberUnlockedCitizenshipMooney(address, unlocked)
        setStakeToClaim(true)
      }
      if (heldStakeInReceipt(receipt)) setStakeToClaim(true)
      return { receipt, memberWei: pay }
    },
    [account, citizenContract, address, mintName, mintFormId, selectedChain]
  )

  const handlePostMint = useCallback(
    async (
      mintedTokenId: string,
      profile: CitizenProfileMintFields,
      imageURI: string,
      mintedImage?: File | null
    ) => {
      // Seeded exactly as everyone else will see it. The owner's own profile is
      // added once the server has linked it.
      const citizenName = isPrivate ? citizenLabel(mintedTokenId) : citizenData.name
      if (isPrivate) keepNameOutOfLinks(mintedTokenId)
      const citizenPrettyLink = generatePrettyLinkWithId(citizenName, mintedTokenId)

      // Clear unresolved payment state immediately once the on-chain mint is
      // confirmed so recovery banners disappear and repayment stays locked.
      discountPaymentRef.current = null
      clearDiscountPaymentSession(address)
      clearUnresolvedCheckoutPayment(address)
      setUnresolvedPayment(null)

      // The citizen's on-chain tokenURI is a Tableland gateway query, so its
      // metadata (name/image/attributes) only resolves once Tableland has
      // indexed the row inserted during mint — which routinely takes longer
      // than a minute under load. Onboarding success must NOT block on that:
      // the mint receipt already proves the NFT exists, and every field needed
      // to seed the citizen is known locally (token id, name, profile, image).
      // CitizenProvider's optimistic seed + Tableland polling reconciles the
      // record (including the real tokenURI) as soon as it's indexed, so we
      // seed immediately and never wait on the gateway here.
      //
      // Build the seed entirely from local data (matching the Tableland row
      // shape produced by citizenRowToNFT). Reusing the exact profile fields
      // written on-chain guarantees the seed matches the mint — otherwise it
      // could show un-normalized socials, an un-geocoded location, or worse,
      // view='' (which the directory treats as hidden/deleted) for a citizen
      // minted as 'public'. `profile.location` is already the geocoded
      // `{lat,lng,name}` JSON string and `imageURI` is the `ipfs://` URI that
      // was written on-chain. None of this depends on Tableland indexing.
      const numericTokenId = Number(mintedTokenId)
      const normalizedCitizen = {
        id: numericTokenId,
        metadata: {
          id: numericTokenId,
          uri: '',
          name: citizenName,
          description: profile.bio,
          image: imageURI,
          animation_url: '',
          external_url: '',
          attributes: [
            { trait_type: 'location', value: profile.location },
            { trait_type: 'website', value: profile.website },
            { trait_type: 'discord', value: profile.discord },
            { trait_type: 'twitter', value: profile.twitter },
            { trait_type: 'instagram', value: '' },
            { trait_type: 'linkedin', value: '' },
            { trait_type: 'view', value: profile.view },
            { trait_type: 'formId', value: mintFormId || '' },
            ...(isPrivate ? [{ trait_type: 'offchain', value: 'true' }] : []),
          ],
        },
        owner: address || '',
        tokenURI: '',
        type: 'ERC721',
      }

      // Seed the citizen into context/cache and open the welcome screen FIRST,
      // before any non-critical network side effects (ConvertKit email tagging,
      // referral XP, Discord announcement). A failure in any downstream request
      // must never hide the welcome screen or re-enable the payment button.
      seedCitizen(normalizedCitizen)
      setCheckoutSubstate('complete')
      setMintedTokenId(mintedTokenId)
      const mintedForAddress = getMintedImageForAddress(address)
      setMintedImageFile(mintedImage ?? mintedForAddress?.file ?? null)
      setMintedImageUri(imageURI || mintedForAddress?.uri || null)

      setMintComplete(true)

      // Flag the dashboard tour for this device. Backs up the ?tour=1 query in
      // case the citizen closes the tab on the welcome screen or the redirect
      // loses the query. Renewals don't pass through here, so they never set it.
      try {
        localStorage.setItem('dashboardTourPending', '1')
      } catch {}

      // Clear the onboarding form cache (the citizen cache was just seeded).
      clearCache()

      // Run non-critical post-mint side effects in the background without ever
      // throwing out of handlePostMint.
      // The checkout already paid any referrer. Forget them, so a second mint in
      // this tab is not credited too.
      takeCitizenReferral(address)
      if (isPrivate) {
        // No announcement and no mailing-list tag. The server moves the saved
        // profile onto the new token; if that lags, the daily job finishes it.
        void waitForLinkedProfile().then((linked) => {
          if (linked) return refreshOwnProfile(address)
          setProfileDelayed(true)
        })
        return
      }
      void (async () => {
        const accessToken = await getAccessToken().catch(() => null)
        const summary = await runPostMintNonCriticalTasks([
          ...(citizenData.email
            ? [
                {
                  name: 'convertkit-tag',
                  run: () => tagToNetworkSignup(citizenData.email),
                },
              ]
            : []),
          {
            name: 'discord-notify-new-citizen',
            run: () =>
              fetch('/api/discord/notify-new-citizen', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                },
                body: JSON.stringify({
                  tokenId: mintedTokenId,
                  citizenName,
                  prettyLink: citizenPrettyLink,
                  image: imageURI,
                  description: profile.bio,
                }),
              }),
          },
        ])
        for (const item of summary.failed) {
          console.error(`Post-mint side effect "${item.name}" failed:`, item.error)
        }
      })()
    },
    [
      tagToNetworkSignup,
      citizenData.email,
      citizenData.name,
      mintFormId,
      isPrivate,
      address,
      clearCache,
      seedCitizen,
      getMintedImageForAddress,
    ]
  )

  // Gas Estimation Handler. Returns the buffered gas estimate (and also stores
  // it in state) so callers can use the value immediately without waiting for a
  // re-render — important right after sign-in, when the gas-estimation effect
  // may not have run yet.
  const estimateMintGas = useCallback(async (): Promise<bigint | undefined> => {
    if (!account || !address) {
      return undefined
    }

    const typed = citizenDataRef.current
    const placeholder = placeholderMintFields()
    const estimateName = isPrivate ? placeholder.name : typed.name.trim() || GAS_ESTIMATE_NAME
    const estimateFormId = isPrivate ? placeholder.formId : typed.formResponseId || '0000'
    setIsLoadingGasEstimate(true)

    try {
      const cost: any = await readContractWithRetry({
        contract: citizenContract,
        method: 'getRenewalPrice' as string,
        params: [address, 365 * 24 * 60 * 60],
      })

      const treasuryWei = BigInt(String(cost))
      const { total: payWei } = await citizenPayment(DEFAULT_CHAIN_V5, {
        wallet: address,
        treasuryWei,
      })
      let gasEstimate: bigint = BigInt(0)

      if (isCrossChain) {
        const MSG_VALUE = payWei

        const _options = Options.newOptions().addExecutorLzReceiveOption(
          LZ_RECEIVE_GAS_LIMIT,
          MSG_VALUE
        )

        const transaction = await prepareContractCall({
          contract: crossChainMintContract,
          method: 'crossChainMint' as string,
          params: [
            LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[selectedChainSlug].toString(),
            _options.toHex(),
            address,
            estimateName,
            '',
            'ipfs://placeholder',
            '',
            '',
            '',
            '',
            'public',
            estimateFormId,
          ],
          value: MSG_VALUE + LAYER_ZERO_TRANSFER_COST,
        })

        try {
          const txData =
            typeof transaction.data === 'function' ? await transaction.data() : transaction.data

          if (!txData) {
            throw new Error('Transaction data is undefined')
          }

          gasEstimate = await estimateGasWithAPI({
            chainId: selectedChain.id,
            from: address,
            to: CITIZEN_CROSS_CHAIN_MINT_ADDRESSES[selectedChainSlug],
            data: txData,
            value: `0x${(MSG_VALUE + LAYER_ZERO_TRANSFER_COST).toString(16)}`,
          })
        } catch (estimationError: any) {
          console.error('Gas estimation error (cross-chain):', estimationError)
          gasEstimate = BigInt(500000)
        }
      } else {
        const checkout = await resolveCitizenCheckout(selectedChain)
        const useCheckout = Boolean(checkout)
        const transaction = useCheckout
          ? await prepareContractCall({
              contract: checkout!.contract,
              ...citizenCheckoutMintCall(
                checkout!,
                checkoutProfileTuple({
                  to: address,
                  name: estimateName,
                  bio: '',
                  image: 'ipfs://placeholder',
                  location: '',
                  discord: '',
                  twitter: '',
                  website: '',
                  viewData: 'public',
                  formId: estimateFormId,
                }),
                BigInt(1)
              ),
              value: payWei,
            })
          : await prepareContractCall({
              contract: citizenContract,
              method: 'mintTo' as string,
              params: [
                address,
                estimateName,
                '',
                'ipfs://placeholder',
                '',
                '',
                '',
                '',
                'public',
                estimateFormId,
              ],
              value: cost,
            })

        try {
          const txData =
            typeof transaction.data === 'function' ? await transaction.data() : transaction.data

          if (!txData) {
            throw new Error('Transaction data is undefined')
          }

          gasEstimate = await estimateGasWithAPI({
            chainId: selectedChain.id,
            from: address,
            to: useCheckout ? checkout!.contract.address : CITIZEN_ADDRESSES[defaultChainSlug],
            data: txData,
            value: `0x${(useCheckout ? payWei : BigInt(String(cost))).toString(16)}`,
          })
        } catch (estimationError: any) {
          console.error('Gas estimation error (same-chain):', estimationError)
          gasEstimate = BigInt(350000)
        }
      }

      const bufferPercent = isCrossChain ? 200 : 150
      const gasWithBuffer = applyGasBuffer(gasEstimate, bufferPercent)
      setEstimatedGas(gasWithBuffer)
      setIsLoadingGasEstimate(false)
      return gasWithBuffer
    } catch (error) {
      console.error('Error estimating gas:', error instanceof Error ? error.message : error)
      const fallbackGas = isCrossChain ? BigInt(500000) : BigInt(350000)
      const bufferPercent = isCrossChain ? 200 : 150
      const bufferedFallback = applyGasBuffer(fallbackGas, bufferPercent)
      setEstimatedGas(bufferedFallback)
      setIsLoadingGasEstimate(false)
      return bufferedFallback
    }
  }, [
    account,
    address,
    citizenContract,
    crossChainMintContract,
    selectedChain,
    isCrossChain,
    LAYER_ZERO_TRANSFER_COST,
    selectedChainSlug,
    defaultChainSlug,
    isPrivate,
  ])

  const restoredForRef = useRef<string | null>(null)
  const handleFormRestore = useCallback(
    (restored: any) => {
      const formData = restored?.formData || restored
      if (!formData || typeof formData !== 'object') return

      const cached = formData.citizenData
      if (cached?.name && !nameTouchedRef.current) {
        nameTouchedRef.current = true
        setCitizenData((prev) => ({ ...prev, ...cached, email: cached.email || prev.email }))
      }
      // Older sessions kept the portrait, the crop and the original separately.
      const image = [formData.citizenImage, formData.croppedInputImage, formData.inputImage].find(
        isSerializedFile
      )
      if (image && !photoRef.current) setPhoto(base64ToFile(image))
      if (formData.agreedToCondition) setAgreedToCondition(true)
      if (formData.privateChoices) {
        setPrivateChoices({
          isPublic: formData.privateChoices.isPublic === true,
          newsletter: formData.privateChoices.newsletter === true,
        })
      }
      if (formData.selectedChainSlug) {
        const chain = v4SlugToV5Chain(formData.selectedChainSlug)
        if (chain) setSelectedChain(chain)
      }
    },
    [setAgreedToCondition, setCitizenData, setPhoto, setPrivateChoices, setSelectedChain]
  )

  useEffect(() => {
    if (!isClientHydrated || !router.isReady) return
    const returnAddress =
      router.query.onrampSuccess === 'true' ? getAddressFromJWT() || undefined : undefined
    const restoreFor = address ?? returnAddress
    if (!restoreFor || restoredForRef.current === restoreFor) return
    restoredForRef.current = restoreFor
    const restored = getCachedForm(address ? undefined : returnAddress)
    if (restored) handleFormRestore(restored)
  }, [
    isClientHydrated,
    router.isReady,
    router.query.onrampSuccess,
    address,
    getAddressFromJWT,
    getCachedForm,
    handleFormRestore,
  ])

  // Fill in what the sign-in already told us. A different account on the same
  // tab starts clean, so one person's name never ends up on another's passport.
  const privyUserId = authenticated ? privyUser?.id : undefined
  const lastUserIdRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (lastUserIdRef.current && lastUserIdRef.current !== privyUserId) {
      nameTouchedRef.current = false
      restoredForRef.current = null
      setCitizenData(() => EMPTY_CITIZEN)
      setPhoto(null)
      setAgreedToCondition(false)
      setPrivateChoices(NO_CHOICES)
      setPayError(null)
      setMembership('checking')
      setMintComplete(false)
      setCheckoutSubstate(null)
      savedProfileRef.current = null
    }
    lastUserIdRef.current = privyUserId
    if (!privyUserId) return
    const prefill = prefillFromPrivyUser(privyUser)
    setCitizenData((prev) => ({
      ...prev,
      name: nameTouchedRef.current ? prev.name : prev.name || prefill.name,
      email: prefill.email || prev.email,
    }))
  }, [privyUserId, privyUser, setAgreedToCondition, setCitizenData, setPhoto, setPrivateChoices])

  useEffect(() => {
    if (!address || restoredForRef.current !== address || mintComplete || !citizenData.name) return
    const timer = setTimeout(() => void saveProgress(), 400)
    return () => clearTimeout(timer)
  }, [
    address,
    citizenData,
    photo,
    agreedToCondition,
    privateChoices,
    onrampChainSlug,
    mintComplete,
    saveProgress,
  ])

  // Mint Handler
  const callMint = useCallback(async () => {
    setPayError(null)
    const mintType: MintType = discountQuote ? 'discount' : freeMint ? 'sponsored' : 'paid'
    // Card when this click opens the onramp or the visitor already returned
    // from one. Crypto when the wallet can cover the mint.
    let paymentMethod: PaymentMethod = paidWithCardRef.current ? 'card' : 'crypto'
    const noteMintClick = () =>
      trackSignupStep('mint_clicked', { mint_type: mintType, payment_method: paymentMethod })
    // Validation
    const selectedImage = photoRef.current

    if (!address) {
      noteMintClick()
      return setPayError(WALLET_NOT_READY)
    }

    if (mintComplete) {
      return
    }

    if (mintInFlightRef.current) {
      return
    }
    mintInFlightRef.current = true
    try {
      // Read persisted unresolved/saved payments synchronously so a fast click
      // right after reload (before effects settle) can never bypass the lock.
      const persistedUnresolved =
        unresolvedPayment && unresolvedPayment.address.toLowerCase() === address.toLowerCase()
          ? unresolvedPayment
          : readUnresolvedCheckoutPayment(address)

      const existingSavedPayment =
        discountPaymentRef.current &&
        discountPaymentRef.current.address.toLowerCase() === address.toLowerCase()
          ? discountPaymentRef.current
          : readDiscountPaymentFromSession(address)

      const matchedFromSession = matchesSavedDiscountPayment(existingSavedPayment, {
        token: inviteToken ?? persistedUnresolved?.token,
        address,
      })
        ? existingSavedPayment
        : null

      const matchingSavedDiscountPayment: SavedDiscountPayment | null =
        matchedFromSession ??
        (persistedUnresolved?.kind === 'discount_activation_failed' &&
        persistedUnresolved.txHash &&
        persistedUnresolved.token === (inviteToken ?? persistedUnresolved.token)
          ? {
              token: persistedUnresolved.token,
              txHash: persistedUnresolved.txHash,
              dueWei: persistedUnresolved.dueWei ?? discountQuote?.dueWei ?? '0',
              address: persistedUnresolved.address,
            }
          : null)

      const isDiscountFlow = Boolean(discountQuote || matchingSavedDiscountPayment)

      // Never allow a fresh payment while a prior on-chain payment is unresolved.
      // Resuming an unresolved discount payment is only allowed when it reuses
      // the exact confirmed saved payment without charging the wallet again.
      if (persistedUnresolved && !matchingSavedDiscountPayment) {
        setUnresolvedPayment(persistedUnresolved)
        setActiveTxHash(persistedUnresolved.txHash)
        setActiveTxChainId(persistedUnresolved.chainId)
        setCheckoutSubstate(
          persistedUnresolved.kind === 'discount_activation_failed'
            ? 'recovery_discount_activation'
            : 'recovery_unverified_tx'
        )
        return
      }

      setIsLoadingMint(true)

      // When resuming an already-confirmed discount payment, do not block on the
      // GET invite check — POST /api/mission/freeMint authoritatively verifies
      // the paymentTxHash (or refunds it if the quote changed).
      if (invitePending && !matchingSavedDiscountPayment) {
        setIsLoadingMint(false)
        noteMintClick()
        return setPayError('We are still checking your invite. Wait a few seconds and try again.')
      }

      setCheckoutSubstate(
        matchingSavedDiscountPayment
          ? 'resuming_activation'
          : freeMint
          ? 'verifying_invite'
          : 'checking_balance'
      )
      if (matchingSavedDiscountPayment) {
        discountPaymentRef.current = matchingSavedDiscountPayment
        setActiveTxHash(matchingSavedDiscountPayment.txHash)
        setActiveTxChainId(DEFAULT_CHAIN_V5.id)
      }

      // Sponsored mints skip gas checks (the relayer pays everything).
      // Discount invites pay a quoted share on the citizenship chain, so they
      // skip the full mint gas estimate too. For paid mints, the user may have
      // just signed in at this step, so the gas-estimation effect may not have
      // run yet. Estimate inline and use the returned value rather than erroring
      // out and forcing a retry.
      let gasToUse = BigInt(0)
      if (!freeMint && !isDiscountFlow) {
        gasToUse = estimatedGas ?? BigInt(0)
        if (!gasToUse || gasToUse === BigInt(0)) {
          gasToUse = (await estimateMintGas()) ?? BigInt(0)
        }

        if (
          !gasToUse ||
          gasToUse === BigInt(0) ||
          !effectiveGasPrice ||
          effectiveGasPrice === BigInt(0)
        ) {
          setIsLoadingMint(false)
          setCheckoutSubstate(null)
          noteMintClick()
          return setPayError('We could not get the network fee. Wait a moment and try again.')
        }
      }

      let mintReported = false
      let confirmedTxHash: string | undefined = matchingSavedDiscountPayment?.txHash
      let mintedImageUri = ''
      let sentPaymentRecorded = false
      let mintedImageFile: File | null = null
      let confirmedTxChainId: number | undefined = matchingSavedDiscountPayment
        ? DEFAULT_CHAIN_V5.id
        : undefined
      let confirmedTxChainName: string | undefined = matchingSavedDiscountPayment
        ? DEFAULT_CHAIN_V5.name
        : undefined

      try {
        let treasuryWei = BigInt(0)
        let payWei = BigInt(0)

        // Refresh live balance before deciding whether the user needs to fund.
        // Never ask for funds when a confirmed discount payment is already on-chain
        // or when the mint is sponsored.
        if (!freeMint && !matchingSavedDiscountPayment) {
          const [fresh, membership] = await Promise.all([
            fetchFreshBalance(),
            probeCitizen(DEFAULT_CHAIN_V5, address).catch(() => null),
          ])
          // Paid in another tab or on another device.
          if (membership?.status === 'citizen') {
            setIsLoadingMint(false)
            return void settleRef.current()
          }
          if (isPrivate) {
            // Before the balance check, so nobody buys ETH for a signup we can't store.
            const typed = citizenDataRef.current
            await saveSignup({
              wallet: address,
              statedCountry,
              photo: selectedImage,
              profile: {
                name: typed.name,
                email: typed.email,
                bio: '',
                city: '',
                discord: '',
                twitter: '',
                instagram: '',
                linkedin: '',
                website: '',
                ...privateChoicesRef.current,
              },
            })
          }
          const currentBalanceWei = fresh?.wei ?? nativeBalanceWei ?? BigInt(0)
          const currentWalletChain = fresh?.chain ?? walletChain

          if (discountQuote) {
            if (currentWalletChain && currentWalletChain.id !== DEFAULT_CHAIN_V5.id) {
              setIsLoadingMint(false)
              setCheckoutSubstate(null)
              noteMintClick()
              return setPayError(`Switch your wallet to ${DEFAULT_CHAIN_V5.name} and try again.`)
            }
            const balanceCheck = evaluateCheckoutBalance({
              balanceWei: currentBalanceWei,
              freeMint: false,
              discountQuote,
              hasSavedDiscountPayment: false,
              effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
            })
            if (!balanceCheck.sufficient) {
              trackSignupStep('needs_funds')
              paidWithCardRef.current = true
              paymentMethod = 'card'
              noteMintClick()
              const shortfallEth = Number(balanceCheck.shortfallWei) / 1e18
              onrampShortfallEthRef.current = shortfallEth
              setRequiredEthAmount(shortfallEth * 1.15)
              setOnrampModalOpen(true)
              setIsLoadingMint(false)
              setCheckoutSubstate(null)
              return
            }
          } else {
            const cost: any = await readContractWithRetry({
              contract: citizenContract,
              method: 'getRenewalPrice' as string,
              params: [address, 365 * 24 * 60 * 60],
            })
            treasuryWei = BigInt(String(cost))
            payWei = (await citizenPayment(DEFAULT_CHAIN_V5, { wallet: address, treasuryWei }))
              .total
            if (agreedWeiRef.current !== null && payWei !== agreedWeiRef.current) {
              setRenewalPriceWei(payWei)
              setPayError(priceChanged(payWei))
              setIsLoadingMint(false)
              setCheckoutSubstate(null)
              return
            }

            const balanceCheck = evaluateCheckoutBalance({
              balanceWei: currentBalanceWei,
              freeMint: false,
              payWei,
              estimatedGas: gasToUse,
              effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
              isCrossChain,
              layerZeroTransferCostWei: LAYER_ZERO_TRANSFER_COST,
            })

            if (!balanceCheck.sufficient) {
              const shortfallEth = Number(balanceCheck.shortfallWei) / 1e18
              const requiredAmount = shortfallEth * 1.15

              trackSignupStep('needs_funds')
              paidWithCardRef.current = true
              paymentMethod = 'card'
              noteMintClick()
              onrampShortfallEthRef.current = shortfallEth
              setRequiredEthAmount(requiredAmount)
              setOnrampModalOpen(true)
              setIsLoadingMint(false)
              setCheckoutSubstate(null)
              return
            }
          }
        }

        noteMintClick()
        if (matchingSavedDiscountPayment) {
          setCheckoutSubstate('payment_confirmed')
        } else if (freeMint) {
          setCheckoutSubstate('sponsored_verified')
        } else {
          setCheckoutSubstate('preparing_profile')
        }

        // Upload to IPFS before taking payment so an upload failure never charges the user.
        const imageToUse =
          selectedImage ??
          (await loadDefaultImageFile(DEFAULT_CITIZEN_IMAGE_PATH, 'citizen-default.png'))
        // IPFS files are permanent, so a private signup only ever pins the badge.
        const imageToPin = isPrivate
          ? await loadDefaultImageFile(DEFAULT_CITIZEN_IMAGE_PATH, PLACEHOLDER_IMAGE_FILENAME)
          : renameFile(imageToUse, `${citizenData.name} Citizen Image`)
        const { cid: newImageIpfsHash } = await pinBlobOrFile(imageToPin)

        if (!newImageIpfsHash) {
          trackMintError({
            plan: 'citizen',
            error_type: 'network',
            step: 'ipfs',
            mint_type: mintType,
            payment_method: paymentMethod,
          })
          setIsLoadingMint(false)
          if (matchingSavedDiscountPayment) {
            const paused: UnresolvedCheckoutPayment = {
              kind: 'discount_activation_failed',
              mode: 'discount',
              address,
              txHash: matchingSavedDiscountPayment.txHash,
              chainId: DEFAULT_CHAIN_V5.id,
              chainName: DEFAULT_CHAIN_V5.name,
              token: inviteToken ?? matchingSavedDiscountPayment.token,
              dueWei: discountQuote?.dueWei ?? matchingSavedDiscountPayment.dueWei,
              imageUri: persistedUnresolved?.imageUri,
              errorMessage: 'We could not save your photo. Try again.',
              submittedAt: Date.now(),
            }
            writeUnresolvedCheckoutPayment(paused)
            setUnresolvedPayment(paused)
            setCheckoutSubstate('recovery_discount_activation')
          } else {
            setCheckoutSubstate(null)
          }
          return setPayError('We could not save your photo, so nothing was charged. Try again.')
        }

        mintedImageUri = `ipfs://${newImageIpfsHash}`
        mintedImageFile = imageToUse
        lastMintedImageRef.current = {
          address,
          uri: mintedImageUri,
          file: imageToUse,
        }

        // Resolve the optional profile fields once (this geocodes the location via
        // a network call) and reuse the result for both the mint and the local
        // cache seed so they can never drift apart.
        const profile = await buildMintProfile()

        trackSignupStep('mint_submitted', { mint_type: mintType, payment_method: paymentMethod })

        // Saved the moment it is sent, so a reload before it confirms can never
        // bring the pay button back.
        const recordSent = (txHash: string, mode: 'discount' | 'cross_chain' | 'direct') => {
          const isDiscount = mode === 'discount'
          sentPaymentRecorded = true
          writeUnresolvedCheckoutPayment({
            kind: isDiscount ? 'discount_activation_failed' : 'tx_submitted_unverified',
            mode,
            address,
            txHash,
            chainId: isDiscount ? DEFAULT_CHAIN_V5.id : selectedChain.id,
            chainName: isDiscount ? DEFAULT_CHAIN_V5.name : selectedChain.name,
            token: isDiscount ? inviteToken : undefined,
            dueWei: isDiscount ? discountQuote?.dueWei : undefined,
            memberWei: isDiscount ? undefined : payWei.toString(),
            paymentMethod,
            imageUri: mintedImageUri || undefined,
            submittedAt: Date.now(),
          })
        }

        // Execute mint based on type
        let mint: { receipt: unknown; memberWei?: bigint }
        if (matchingSavedDiscountPayment) {
          setActiveTxHash(matchingSavedDiscountPayment.txHash)
          setActiveTxChainId(DEFAULT_CHAIN_V5.id)
          setCheckoutSubstate('resuming_activation')
          mint = {
            receipt: await executeFreeMint(
              newImageIpfsHash,
              profile,
              matchingSavedDiscountPayment.txHash,
              matchingSavedDiscountPayment.token
            ),
          }
        } else if (discountQuote) {
          const due = BigInt(discountQuote.dueWei)
          let paymentTxHash: string | undefined
          if (due > BigInt(0)) {
            if (!account) {
              throw new Error(WALLET_NOT_READY)
            }
            setCheckoutSubstate('confirming_payment')
            const payment = await sendAndWait(
              {
                transaction: prepareTransaction({
                  client,
                  chain: DEFAULT_CHAIN_V5,
                  to: discountQuote.payTo,
                  value: due,
                }),
                account,
              },
              (txHash) => recordSent(txHash, 'discount')
            )
            paymentTxHash = payment.transactionHash
            confirmedTxHash = paymentTxHash
            confirmedTxChainId = DEFAULT_CHAIN_V5.id
            confirmedTxChainName = DEFAULT_CHAIN_V5.name
            const confirmedPayment: SavedDiscountPayment = {
              token: inviteToken,
              txHash: paymentTxHash,
              dueWei: discountQuote.dueWei,
              address,
            }
            discountPaymentRef.current = confirmedPayment
            writeDiscountPaymentToSession(confirmedPayment)
            const pendingDiscount: UnresolvedCheckoutPayment = {
              kind: 'discount_activation_failed',
              mode: 'discount',
              address,
              txHash: paymentTxHash,
              chainId: DEFAULT_CHAIN_V5.id,
              chainName: DEFAULT_CHAIN_V5.name,
              token: inviteToken,
              dueWei: discountQuote.dueWei,
              imageUri: mintedImageUri || undefined,
              submittedAt: Date.now(),
            }
            writeUnresolvedCheckoutPayment(pendingDiscount)
            setUnresolvedPayment(pendingDiscount)
            setActiveTxHash(paymentTxHash)
            setActiveTxChainId(DEFAULT_CHAIN_V5.id)
            setCheckoutSubstate('payment_confirmed')
          }
          setCheckoutSubstate('activating_sponsored')
          mint = { receipt: await executeFreeMint(newImageIpfsHash, profile, paymentTxHash) }
        } else if (freeMint) {
          setCheckoutSubstate('activating_sponsored')
          mint = { receipt: await executeFreeMint(newImageIpfsHash, profile) }
        } else if (isCrossChain) {
          setCheckoutSubstate('confirming_payment')
          mint = await executeCrossChainMint(
            newImageIpfsHash,
            payWei,
            profile,
            (originTxHash) => {
              confirmedTxHash = originTxHash
              confirmedTxChainId = selectedChain.id
              confirmedTxChainName = selectedChain.name
              const pendingCrossChain: UnresolvedCheckoutPayment = {
                kind: 'tx_submitted_unverified',
                mode: 'cross_chain',
                address,
                txHash: originTxHash,
                chainId: selectedChain.id,
                chainName: selectedChain.name,
                imageUri: mintedImageUri || undefined,
                submittedAt: Date.now(),
              }
              writeUnresolvedCheckoutPayment(pendingCrossChain)
              setUnresolvedPayment(pendingCrossChain)
              setActiveTxHash(originTxHash)
              setActiveTxChainId(selectedChain.id)
              setCheckoutSubstate('activating_cross_chain')
            },
            (txHash) => recordSent(txHash, 'cross_chain')
          )
        } else {
          setCheckoutSubstate('confirming_payment')
          mint = await executeDirectMint(
            newImageIpfsHash,
            treasuryWei,
            payWei,
            profile,
            (txHash) => {
              confirmedTxHash = txHash
              confirmedTxChainId = selectedChain.id
              confirmedTxChainName = selectedChain.name
              const pendingDirect: UnresolvedCheckoutPayment = {
                kind: 'tx_submitted_unverified',
                mode: 'direct',
                address,
                txHash,
                chainId: selectedChain.id,
                chainName: selectedChain.name,
                imageUri: mintedImageUri || undefined,
                submittedAt: Date.now(),
              }
              writeUnresolvedCheckoutPayment(pendingDirect)
              setUnresolvedPayment(pendingDirect)
              setActiveTxHash(txHash)
              setActiveTxChainId(selectedChain.id)
              setCheckoutSubstate('activating_direct')
            },
            (txHash) => recordSent(txHash, 'direct')
          )
        }

        // Verify receipt and extract token ID
        const mintedTokenId = extractTokenIdFromReceipt(mint.receipt)

        if (!mintedTokenId) {
          trackMintError({
            plan: 'citizen',
            error_type: 'unknown',
            step: 'confirm',
            mint_type: mintType,
            payment_method: paymentMethod,
          })
          const receiptTxHash =
            confirmedTxHash ??
            (typeof (mint.receipt as any)?.transactionHash === 'string'
              ? (mint.receipt as any).transactionHash
              : undefined)
          const unverified: UnresolvedCheckoutPayment = {
            kind: isDiscountFlow ? 'discount_activation_failed' : 'tx_submitted_unverified',
            mode: isDiscountFlow
              ? 'discount'
              : freeMint
              ? 'free'
              : isCrossChain
              ? 'cross_chain'
              : 'direct',
            address,
            txHash: receiptTxHash,
            chainId: confirmedTxChainId ?? (freeMint ? DEFAULT_CHAIN_V5.id : selectedChain.id),
            chainName:
              confirmedTxChainName ?? (freeMint ? DEFAULT_CHAIN_V5.name : selectedChain.name),
            token: isDiscountFlow ? inviteToken ?? matchingSavedDiscountPayment?.token : undefined,
            dueWei: discountQuote?.dueWei ?? matchingSavedDiscountPayment?.dueWei,
            imageUri: mintedImageUri || undefined,
            errorMessage: freeMint
              ? undefined
              : 'Your payment was sent, but we could not read the result yet.',
            submittedAt: Date.now(),
          }
          writeUnresolvedCheckoutPayment(unverified)
          setUnresolvedPayment(unverified)
          setActiveTxHash(receiptTxHash)
          setActiveTxChainId(unverified.chainId)
          setCheckoutSubstate(
            isDiscountFlow
              ? 'recovery_discount_activation'
              : freeMint
              ? 'activating_sponsored'
              : 'recovery_unverified_tx'
          )
          setIsLoadingMint(false)
          return
        }

        if (mintedTokenId) {
          trackMintSuccess({
            plan: 'citizen',
            ...mint,
            payment_method: paymentMethod,
            mint_type: mintType,
            claim: mintClaim(address, confirmedTxHash),
          })
          setIsCitizen(true)
          mintReported = true
          await handlePostMint(mintedTokenId, profile, `ipfs://${newImageIpfsHash}`, imageToUse)
          setIsLoadingMint(false)
        }
      } catch (err: any) {
        console.error(err)
        // Once the mint has already been confirmed and reported, never overwrite
        // completion state or re-enable payment.
        if (mintReported) {
          setIsLoadingMint(false)
          return
        }
        noteMintClick()
        trackMintError({
          plan: 'citizen',
          error_type: classifyMintError(err),
          step: 'mint',
          mint_type: mintType,
          payment_method: paymentMethod,
        })

        const friendlyError = friendlyMintError(err)
        if (err instanceof UnconfirmedPaymentError) confirmedTxHash ??= err.transactionHash

        // If an on-chain payment was already confirmed and NOT refunded, first
        // check whether the Citizen NFT actually landed on-chain (e.g. a network
        // timeout after the server already minted). If it did, complete onboarding
        // immediately instead of stranding the user on an error.
        if ((confirmedTxHash || freeMint) && !err?.refunded) {
          const probe = await probeCitizen(DEFAULT_CHAIN_V5, address).catch(() => null)
          if (probe?.status === 'citizen' && probe.tokenId) {
            const fallbackProfile = await buildMintedProfile()
            setIsCitizen(true)
            mintReported = true
            // Read before handlePostMint clears it.
            const recovered = readUnresolvedCheckoutPayment(address)
            void reportRecoveredMint(
              recovered ??
                (freeMint
                  ? {
                      kind: 'tx_submitted_unverified',
                      mode: 'free',
                      address,
                      submittedAt: Date.now(),
                    }
                  : null),
              { readReceiptStatus }
            )
            await handlePostMint(
              probe.tokenId,
              fallbackProfile,
              mintedImageUri || '',
              mintedImageFile
            )
            setIsLoadingMint(false)
            return
          }
        }

        if (confirmedTxHash && !err?.refunded) {
          const unresolved: UnresolvedCheckoutPayment = {
            kind: isDiscountFlow ? 'discount_activation_failed' : 'tx_submitted_unverified',
            mode: isDiscountFlow ? 'discount' : isCrossChain ? 'cross_chain' : 'direct',
            address,
            txHash: confirmedTxHash,
            chainId:
              confirmedTxChainId ?? (isDiscountFlow ? DEFAULT_CHAIN_V5.id : selectedChain.id),
            chainName:
              confirmedTxChainName ?? (isDiscountFlow ? DEFAULT_CHAIN_V5.name : selectedChain.name),
            token: isDiscountFlow ? inviteToken ?? matchingSavedDiscountPayment?.token : undefined,
            dueWei: discountQuote?.dueWei ?? matchingSavedDiscountPayment?.dueWei,
            imageUri: mintedImageUri || undefined,
            errorMessage: friendlyError,
            submittedAt: Date.now(),
          }
          writeUnresolvedCheckoutPayment(unresolved)
          setUnresolvedPayment(unresolved)
          setActiveTxHash(confirmedTxHash)
          setActiveTxChainId(unresolved.chainId)
          setCheckoutSubstate(
            isDiscountFlow ? 'recovery_discount_activation' : 'recovery_unverified_tx'
          )
          setIsLoadingMint(false)
          return
        }

        // Turned down by the network, so there is no payment left to protect.
        if (sentPaymentRecorded) clearUnresolvedCheckoutPayment(address)
        setPayError(friendlyError)
        setCheckoutSubstate(null)
        setActiveTxHash(undefined)
        setActiveTxChainId(undefined)
        setIsLoadingMint(false)
      }
    } finally {
      mintInFlightRef.current = false
    }
  }, [
    trackSignupStep,
    address,
    mintComplete,
    unresolvedPayment,
    estimatedGas,
    estimateMintGas,
    effectiveGasPrice,
    citizenContract,
    LAYER_ZERO_TRANSFER_COST,
    isCrossChain,
    freeMint,
    discountQuote,
    invitePending,
    nativeBalanceWei,
    walletChain,
    fetchFreshBalance,
    selectedChain,
    citizenData.name,
    buildMintProfile,
    buildMintedProfile,
    isPrivate,
    statedCountry,
    account,
    inviteToken,
    executeFreeMint,
    executeCrossChainMint,
    executeDirectMint,
    handlePostMint,
  ])

  const handleCheckMembershipStatus = useCallback(async () => {
    if (!address || isCheckingMembershipStatus) return
    setIsCheckingMembershipStatus(true)
    setCheckoutSubstate('checking_status')
    try {
      const probe = await probeCitizen(DEFAULT_CHAIN_V5, address)
      if (probe.status === 'citizen' && probe.tokenId) {
        const profile = await buildMintedProfile()
        setIsCitizen(true)
        const mintedForAddress = getMintedImageForAddress(address)
        const activeUnresolved =
          unresolvedPayment && unresolvedPayment.address.toLowerCase() === address.toLowerCase()
            ? unresolvedPayment
            : readUnresolvedCheckoutPayment(address)
        const recoveredImageUri = mintedForAddress?.uri || activeUnresolved?.imageUri || ''
        // Use the exact minted IPFS URI when persisted across reloads so a later
        // local image can never replace the one written on-chain, and
        // never fall back to raw uncropped `inputImage`.
        const recoveredImageFile =
          mintedForAddress?.file ?? (recoveredImageUri ? null : photoRef.current)
        void reportRecoveredMint(readUnresolvedCheckoutPayment(address) ?? activeUnresolved, {
          readReceiptStatus,
        })
        await handlePostMint(probe.tokenId, profile, recoveredImageUri, recoveredImageFile)
        return
      }

      const fallbackMessage =
        probe.status === 'error'
          ? 'We could not connect to check. Try again in a moment.'
          : `Nothing on ${destinationChain.name} yet. This can take a few minutes.`

      setUnresolvedPayment((prev) => {
        if (!prev) return prev
        const updated: UnresolvedCheckoutPayment = {
          ...prev,
          errorMessage: fallbackMessage,
        }
        writeUnresolvedCheckoutPayment(updated)
        return updated
      })
      setCheckoutSubstate(
        unresolvedPayment?.kind === 'discount_activation_failed'
          ? 'recovery_discount_activation'
          : 'recovery_unverified_tx'
      )
    } finally {
      setIsCheckingMembershipStatus(false)
    }
  }, [
    address,
    isCheckingMembershipStatus,
    buildMintedProfile,
    getMintedImageForAddress,
    handlePostMint,
    destinationChain.name,
    unresolvedPayment,
  ])

  // Balance Check Handler (used by MoonPay polling and Coinbase onramp return).
  // Fetches the live on-chain balance and evaluates against the SAME
  // discounted / free / saved-payment / standard requirements as callMint.
  const checkBalanceSufficient = useCallback(async () => {
    try {
      if (freeMint) return true

      const existingSaved =
        discountPaymentRef.current &&
        address &&
        discountPaymentRef.current.address.toLowerCase() === address.toLowerCase()
          ? discountPaymentRef.current
          : readDiscountPaymentFromSession(address)
      if (
        discountQuote &&
        matchesSavedDiscountPayment(existingSaved, {
          token: inviteToken,
          address,
        })
      ) {
        return true
      }

      const fresh = await fetchFreshBalance()
      const currentBalanceWei = fresh?.wei ?? nativeBalanceWei ?? BigInt(0)
      const currentWalletChain = fresh?.chain ?? walletChain

      if (discountQuote) {
        if (currentWalletChain && currentWalletChain.id !== DEFAULT_CHAIN_V5.id) {
          return false
        }
        return evaluateCheckoutBalance({
          balanceWei: currentBalanceWei,
          freeMint: false,
          discountQuote,
          effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
        }).sufficient
      }

      const cost: any = await readContractWithRetry({
        contract: citizenContract,
        method: 'getRenewalPrice' as string,
        params: [address, 365 * 24 * 60 * 60],
      })
      if (!address) return false
      const { total: payWei } = await citizenPayment(DEFAULT_CHAIN_V5, {
        wallet: address,
        treasuryWei: BigInt(String(cost)),
      })
      return evaluateCheckoutBalance({
        balanceWei: currentBalanceWei,
        freeMint: false,
        payWei,
        estimatedGas: estimatedGas ?? BigInt(0),
        effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
        isCrossChain,
        layerZeroTransferCostWei: LAYER_ZERO_TRANSFER_COST,
      }).sufficient
    } catch (error) {
      console.error('Error checking balance:', error)
      return false
    }
  }, [
    address,
    citizenContract,
    discountQuote,
    effectiveGasPrice,
    estimatedGas,
    fetchFreshBalance,
    freeMint,
    inviteToken,
    isCrossChain,
    LAYER_ZERO_TRANSFER_COST,
    nativeBalanceWei,
    walletChain,
  ])

  useEffect(() => {
    if (!active || !address) {
      setRenewalPriceWei(null)
      return
    }

    let cancelled = false
    setIsLoadingRenewalPrice(true)
    readContractWithRetry({
      contract: citizenContract,
      method: 'getRenewalPrice' as string,
      params: [address, ONE_YEAR_SECONDS],
    })
      .then(async (cost: unknown) => {
        if (cancelled) return
        const treasury = BigInt(String(cost))
        const { total } = await citizenPayment(DEFAULT_CHAIN_V5, {
          wallet: address,
          treasuryWei: treasury,
        })
        if (cancelled) return
        setRenewalPriceWei(total)
        setIsLoadingRenewalPrice(false)
      })
      .catch((err) => {
        console.error('Failed to fetch citizenship renewal price:', err)
        if (!cancelled) {
          setRenewalPriceWei(null)
          setIsLoadingRenewalPrice(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [active, address, citizenContract, selectedChain])

  useEffect(() => {
    if (active) void estimateMintGas()
  }, [active, estimateMintGas])

  useEffect(() => {
    if (!onrampModalOpen) onrampOpenTrackedRef.current = false
  }, [onrampModalOpen])

  const checkoutQuoteRef = useRef(checkoutQuote)
  checkoutQuoteRef.current = checkoutQuote
  const publicEthPriceRef = useRef(publicEthPrice)
  publicEthPriceRef.current = publicEthPrice
  const handleOnrampProvider = useCallback((provider: OnrampProvider) => {
    rememberCitizenOnrampProvider(provider)
    if (onrampOpenTrackedRef.current) return
    onrampOpenTrackedRef.current = true
    const quoteUsd = checkoutQuoteRef.current?.valueUsd
    const ethPrice = publicEthPriceRef.current
    const valueUsd =
      quoteUsd && quoteUsd > 0
        ? quoteUsd
        : ethPrice
        ? Math.round(onrampShortfallEthRef.current * ethPrice)
        : undefined
    trackCitizenOnrampOpened({
      onramp_provider: provider,
      shortfall_eth: onrampShortfallEthRef.current,
      chain: selectedChainSlugRef.current,
      ...(valueUsd !== undefined ? { value_usd: valueUsd } : {}),
    })
  }, [])

  // `?onrampSuccess` is handled here, before useOnrampAutoTransaction starts
  // the mint. Not routed through signupStepsTracked: that ref would drop the
  // return when other step names were already sent on this mount.
  useEffect(() => {
    if (!isClientHydrated || !router.isReady) return
    if (router.query.onrampSuccess !== 'true') {
      onrampReturnTrackedRef.current = false
      return
    }
    if (onrampReturnTrackedRef.current) return
    onrampReturnTrackedRef.current = true
    const jwtAddress = getAddressFromJWT()
    const restored = restoreCache(jwtAddress || undefined)
    trackCitizenOnrampReturned({
      success: Boolean(restored?.formData?.citizenData),
      onramp_provider: readCitizenOnrampProvider(),
    })
  }, [
    isClientHydrated,
    router.isReady,
    router.query.onrampSuccess,
    getAddressFromJWT,
    restoreCache,
  ])

  // Card checkout converts USDC to ETH inside the funding modal. A 3-D Secure
  // reload closes that modal, so reopen it and let the saved intent finish.
  useEffect(() => {
    if (resumedCardCheckoutRef.current || !address) return
    // Minting needs the restored profile. Opening the modal first can swap and
    // submit before the cached name and terms are back.
    if (!citizenData.name || !agreedToCondition) return
    if (
      !pendingCardAutoSwapIntent(readOnrampReturnIntent(), {
        address,
        chainSlug: onrampChainSlug,
        context: 'citizen',
      })
    ) {
      return
    }
    resumedCardCheckoutRef.current = true
    setOnrampProvider('card')
    setOnrampModalOpen(true)
  }, [address, onrampChainSlug, citizenData.name, agreedToCondition])

  useOnrampAutoTransaction({
    address,
    context: 'citizen',
    expectedChainSlug: onrampChainSlug,
    refetchNativeBalance,
    onTransaction: callMint,
    onFormRestore: handleFormRestore,
    checkBalanceSufficient,
    shouldProceed: (restored) => Boolean((restored.formData || restored).agreedToCondition),
    restoreCache: getCachedForm,
    getChainSlugFromCache: (restored) => restored?.formData?.selectedChainSlug,
    setSelectedWallet,
    // Runs once the return from card checkout is verified, just before the wait
    // for its funds.
    waitForReady: () => {
      setAwaitingFunds(true)
      if (invitePending) return false
      const gasEstimateReady =
        Boolean(freeMint || discountQuote) || (!isLoadingGasEstimate && estimatedGas > BigInt(0))
      const gasPriceReady =
        Boolean(freeMint) || (effectiveGasPrice !== undefined && effectiveGasPrice > BigInt(0))
      return gasEstimateReady && gasPriceReady && Boolean(citizenDataRef.current.name)
    },
  })

  // Hydrate any unresolved on-chain payment from sessionStorage after a page
  // refresh so the user is never asked to pay again while their prior payment
  // is still awaiting activation or confirmation. Also clear stale recovery
  // state if the user switches to a different wallet address.
  useEffect(() => {
    if (!isClientHydrated || !address || mintComplete) return

    const storedUnresolved = readUnresolvedCheckoutPayment(address)
    if (storedUnresolved) {
      setUnresolvedPayment((prev) =>
        prev && prev.address.toLowerCase() === address.toLowerCase() ? prev : storedUnresolved
      )
      setActiveTxHash((prev) =>
        prev && unresolvedPayment?.address.toLowerCase() === address.toLowerCase()
          ? prev
          : storedUnresolved.txHash
      )
      setActiveTxChainId((prev) =>
        prev && unresolvedPayment?.address.toLowerCase() === address.toLowerCase()
          ? prev
          : storedUnresolved.chainId
      )
      setCheckoutSubstate((prev) =>
        prev && unresolvedPayment?.address.toLowerCase() === address.toLowerCase()
          ? prev
          : restoredCheckoutSubstate(storedUnresolved)
      )
      return
    }

    const savedDiscount =
      discountPaymentRef.current &&
      discountPaymentRef.current.address.toLowerCase() === address.toLowerCase()
        ? discountPaymentRef.current
        : readDiscountPaymentFromSession(address)
    if (
      matchesSavedDiscountPayment(savedDiscount, {
        token: inviteToken,
        address,
      })
    ) {
      discountPaymentRef.current = savedDiscount
      const restored: UnresolvedCheckoutPayment = {
        kind: 'discount_activation_failed',
        mode: 'discount',
        address,
        txHash: savedDiscount.txHash,
        chainId: DEFAULT_CHAIN_V5.id,
        chainName: DEFAULT_CHAIN_V5.name,
        token: savedDiscount.token ?? inviteToken,
        dueWei: discountQuote?.dueWei ?? savedDiscount.dueWei,
        submittedAt: Date.now(),
      }
      setUnresolvedPayment((prev) =>
        prev && prev.address.toLowerCase() === address.toLowerCase() ? prev : restored
      )
      setActiveTxHash(savedDiscount.txHash)
      setActiveTxChainId(DEFAULT_CHAIN_V5.id)
      setCheckoutSubstate((prev) =>
        prev && unresolvedPayment?.address.toLowerCase() === address.toLowerCase()
          ? prev
          : 'recovery_discount_activation'
      )
      return
    }

    if (unresolvedPayment && unresolvedPayment.address.toLowerCase() !== address.toLowerCase()) {
      setUnresolvedPayment(null)
      setActiveTxHash(undefined)
      setActiveTxChainId(undefined)
      setCheckoutSubstate(null)
    }
  }, [isClientHydrated, address, mintComplete, discountQuote, inviteToken, unresolvedPayment])

  // Read persisted unresolved/saved payments synchronously on hydrated renders
  // so there is never a pre-effect window after reload where the payment button
  // appears unlocked while a prior transaction is unresolved.
  const effectiveUnresolvedPayment: UnresolvedCheckoutPayment | null = useMemo(() => {
    if (mintComplete) return null
    if (
      unresolvedPayment &&
      (!address || unresolvedPayment.address.toLowerCase() === address.toLowerCase())
    ) {
      return unresolvedPayment
    }
    if (!isClientHydrated || !address) return null
    const storedUnresolved = readUnresolvedCheckoutPayment(address)
    if (storedUnresolved) return storedUnresolved

    const savedDiscount =
      discountPaymentRef.current &&
      discountPaymentRef.current.address.toLowerCase() === address.toLowerCase()
        ? discountPaymentRef.current
        : readDiscountPaymentFromSession(address)
    if (matchesSavedDiscountPayment(savedDiscount, { token: inviteToken, address })) {
      return {
        kind: 'discount_activation_failed',
        mode: 'discount',
        address,
        txHash: savedDiscount.txHash,
        chainId: DEFAULT_CHAIN_V5.id,
        chainName: DEFAULT_CHAIN_V5.name,
        token: savedDiscount.token ?? inviteToken,
        dueWei: discountQuote?.dueWei ?? savedDiscount.dueWei,
        submittedAt: Date.now(),
      }
    }
    return null
  }, [
    mintComplete,
    unresolvedPayment,
    address,
    isClientHydrated,
    inviteToken,
    discountQuote?.dueWei,
  ])

  const repaymentBlocked = shouldBlockRepayment({
    isLoadingMint,
    mintComplete,
    unresolvedPayment: effectiveUnresolvedPayment,
  })

  const checkoutProgressView = useMemo(() => {
    const effectiveSubstate: CheckoutProgressSubstate | null =
      checkoutSubstate ??
      (mintComplete
        ? 'complete'
        : effectiveUnresolvedPayment
        ? restoredCheckoutSubstate(effectiveUnresolvedPayment)
        : isLoadingMint
        ? 'checking_balance'
        : null)

    if (!effectiveSubstate) return null

    return buildCheckoutProgressView({
      substate: effectiveSubstate,
      chainName:
        effectiveUnresolvedPayment?.chainName ??
        (discountQuote ? DEFAULT_CHAIN_V5.name : selectedChain?.name ?? 'Arbitrum'),
      destinationChainName: destinationChain?.name ?? 'Arbitrum',
      txHash: activeTxHash ?? effectiveUnresolvedPayment?.txHash,
      chainId: activeTxChainId ?? effectiveUnresolvedPayment?.chainId,
      errorMessage: effectiveUnresolvedPayment?.errorMessage,
      free: effectiveUnresolvedPayment ? effectiveUnresolvedPayment.mode === 'free' : freeMint,
    })
  }, [
    freeMint,
    checkoutSubstate,
    mintComplete,
    effectiveUnresolvedPayment,
    isLoadingMint,
    discountQuote,
    selectedChain?.name,
    destinationChain?.name,
    activeTxHash,
    activeTxChainId,
  ])

  useEffect(() => {
    if (!address) return
    let cancelled = false
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), INVITE_CHECK_TIMEOUT_MS)

    // Leave the invite pending (never a full-price mint) but surface a retry.
    const failInviteCheck = (message: string) => {
      if (cancelled) return
      setInviteCheckError(message)
    }

    const checkEligibility = async () => {
      if (inviteToken) {
        // A refetch must not render as a resolved full-price mint. Dropping the
        // quote without clearing the resolved token makes `invitePending` false
        // while the new eligibility check is still in flight.
        setDiscountQuote(null)
        setFreeMint(false)
        setTrialInvite(null)
        setResolvedInviteToken(null)
        setInviteCheckError(null)
      }
      // A magic-link invite token makes this wallet eligible for a sponsored
      // or discounted mint even without a contribution history. Send the
      // invite token via header instead of query string to prevent leakage
      // via browser history, analytics, and Referer headers.
      const headers: Record<string, string> = {}
      if (inviteToken) {
        headers['x-invite-token'] = inviteToken
      }
      let res: Response
      try {
        res = await fetch(`/api/mission/freeMint?address=${address}`, {
          method: 'GET',
          headers,
          signal: controller.signal,
        })
      } catch (err: any) {
        if (cancelled) return
        // Blocked by an extension, offline, or timed out.
        console.error('Eligibility check failed:', err)
        if (inviteToken) {
          failInviteCheck(
            err?.name === 'AbortError'
              ? 'Checking your invite is taking too long. Try again.'
              : 'Could not reach MoonDAO to check your invite. Check your connection or disable ad blockers, then try again.'
          )
        }
        return
      }
      if (cancelled) return
      if (!res.ok) {
        const errorText = await res.text().catch(() => '')
        console.error(errorText)
        let serverMessage: string | null = null
        try {
          const parsed = JSON.parse(errorText)
          if (typeof parsed?.error === 'string' && parsed.error) serverMessage = parsed.error
        } catch {
          /* response was not JSON */
        }
        // For invite tokens: distinguish between transient errors and
        // validation failures. Invalid/expired tokens return 400.
        if (inviteToken && res.status !== 400) {
          // Transient (5xx, 429, firewall). Leave the invite pending so a valid
          // link isn't shown as a full-price mint, and offer a retry.
          failInviteCheck(
            res.status === 429
              ? 'Too many requests. Please wait a moment and try again.'
              : serverMessage || 'We could not verify your invite right now. Please try again.'
          )
        } else if (inviteToken && res.status === 400) {
          setFreeMint(false)
          setDiscountQuote(null)
          setResolvedInviteToken(inviteToken)
          setPayError(
            `${
              serverMessage || 'This invite link has expired or was already used.'
            } You can still join at the regular price.`
          )
        } else if (!inviteToken) {
          setFreeMint(false)
          setDiscountQuote(null)
        }
      } else {
        let data: any
        try {
          ;({ data } = await res.json())
          if (!data) throw new Error('Eligibility response had no data')
        } catch (err) {
          console.error('Eligibility response could not be read:', err)
          if (inviteToken) {
            failInviteCheck('We could not verify your invite right now. Please try again.')
          }
          return
        }
        if (cancelled) return
        if (inviteToken) setResolvedInviteToken(inviteToken)
        if (isPrivate) {
          setFreeMintUnavailable(Boolean(data.eligible))
          return
        }
        if (data.sponsored === false && data.dueWei && data.payTo) {
          setFreeMint(false)
          setDiscountQuote({
            discountBps: Number(data.discountBps),
            fullPriceWei: String(data.fullPriceWei),
            dueWei: String(data.dueWei),
            payTo: String(data.payTo),
          })
        } else if (data.eligible) {
          setDiscountQuote(null)
          setFreeMint(true)
          setTrialInvite(
            data.trialDays && data.trialOperator
              ? { days: Number(data.trialDays), operator: String(data.trialOperator) }
              : null
          )
        } else {
          // Clear sponsored state when definitively ineligible (200 OK means the
          // service is up and the invite/eligibility was checked successfully).
          setDiscountQuote(null)
          setFreeMint(false)
        }
      }
    }
    checkEligibility().finally(() => clearTimeout(timeout))
    return () => {
      cancelled = true
      clearTimeout(timeout)
      controller.abort()
    }
  }, [address, inviteToken, inviteCheckNonce, isPrivate])

  // The check above needs a wallet. If none turns up, say so instead of showing
  // "Checking your invite" forever. The check clears this once it can run.
  useEffect(() => {
    if (!authenticated || address || !inviteToken) return
    const timer = setTimeout(
      () =>
        setInviteCheckError(
          'We could not finish setting up your account. Refresh the page and try again.'
        ),
      INVITE_CHECK_TIMEOUT_MS
    )
    return () => clearTimeout(timer)
  }, [authenticated, address, inviteToken, inviteCheckNonce])

  // Someone who already has a citizenship must never reach the pay button. If a
  // payment was still unresolved, finding the citizenship also settles it.
  const settleRef = useRef(handleCheckMembershipStatus)
  settleRef.current = handleCheckMembershipStatus
  useEffect(() => {
    if (!active || !address || mintComplete) return
    let cancelled = false
    setMembership('checking')
    probeCitizen(DEFAULT_CHAIN_V5, address)
      .catch((): CitizenProbe => ({ status: 'error' }))
      .then((probe) => {
        if (cancelled || mintInFlightRef.current) return
        if (probe.status === 'citizen' && readUnresolvedCheckoutPayment(address)) {
          void settleRef.current()
          return
        }
        setMembership(probe.status)
      })
    return () => {
      cancelled = true
    }
  }, [active, address, mintComplete])

  // Follow a payment that was sent before this page loaded, or that outlasted
  // the wait after paying, until the network settles it one way or the other.
  const pendingTxHash = effectiveUnresolvedPayment?.txHash
  const pendingChainId = effectiveUnresolvedPayment?.chainId
  const pendingSince = effectiveUnresolvedPayment?.submittedAt ?? 0
  const pendingMode = effectiveUnresolvedPayment?.mode
  useEffect(() => {
    const isFree = pendingMode === 'free'
    if (!active || !address || !pendingChainId || !(pendingTxHash || isFree)) return
    if (isLoadingMint || mintComplete) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const startedAt = Date.now()
    const release = (message: string) => {
      clearUnresolvedCheckoutPayment(address)
      if (pendingMode === 'discount') {
        clearDiscountPaymentSession(address)
        discountPaymentRef.current = null
      }
      setUnresolvedPayment(null)
      setActiveTxHash(undefined)
      setActiveTxChainId(undefined)
      setCheckoutSubstate(null)
      setPayError(message)
    }
    const rpc = getRpcClient({ client, chain: defineChain(pendingChainId) }) as any
    const check = async () => {
      try {
        const params = [pendingTxHash]
        const receipt = pendingTxHash
          ? await rpc({ method: 'eth_getTransactionReceipt', params })
          : null
        const known =
          Boolean(receipt) ||
          (Boolean(pendingTxHash) &&
            Boolean(await rpc({ method: 'eth_getTransactionByHash', params })))
        if (cancelled) return
        const outcome = pendingPaymentOutcome({
          receiptStatus: receipt?.status ?? null,
          known,
          ageMs: Date.now() - pendingSince,
        })
        if (outcome === 'failed') {
          return release(
            isFree
              ? 'Your citizenship was not created. It is still free, so try again.'
              : 'The network turned the payment down, so you did not pay. Try again.'
          )
        }
        if (outcome === 'lost') {
          return release(
            isFree
              ? 'Your citizenship was not created. It is still free, so try again.'
              : 'Your last payment never went through, so you did not pay. Try again.'
          )
        }
        // A discounted citizenship is created by the server once someone resumes it.
        if (isFree || (outcome === 'landed' && pendingMode !== 'discount')) {
          setCheckoutSubstate((prev) =>
            prev !== 'awaiting_payment'
              ? prev
              : pendingMode === 'cross_chain'
              ? 'activating_cross_chain'
              : isFree
              ? 'activating_sponsored'
              : 'activating_direct'
          )
          const probe = await probeCitizen(DEFAULT_CHAIN_V5, address)
          if (cancelled) return
          if (probe.status === 'citizen') return void settleRef.current()
        }
      } catch (err) {
        console.warn('Could not look up the last payment:', err)
      }
      if (cancelled) return
      if (Date.now() - startedAt > PENDING_PATIENCE_MS && pendingMode !== 'discount') {
        setCheckoutSubstate((prev) =>
          prev === 'checking_status' ? prev : 'recovery_unverified_tx'
        )
      }
      timer = setTimeout(check, Date.now() - startedAt < 60_000 ? 3_000 : 10_000)
    }
    void check()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    active,
    address,
    isLoadingMint,
    mintComplete,
    pendingTxHash,
    pendingChainId,
    pendingMode,
    pendingSince,
  ])

  // ===== The pay button =====

  const payChain = discountQuote ? DEFAULT_CHAIN_V5 : selectedChain
  const readiness = {
    account,
    address,
    callMint,
    chain: payChain,
    citizenData,
    gasReady: Boolean(freeMint || (effectiveGasPrice && effectiveGasPrice > BigInt(0))),
    held: holdPayment || invitePending,
    membership,
    needsWallet: !freeMint || Boolean(trialInvite),
    wallets,
  }
  // `pay` spans several renders, so it reads whatever the newest one produced.
  const latest = useRef(readiness)
  latest.current = readiness

  const saveProfile = useCallback(async () => {
    const name = citizenDataRef.current.name.trim()
    const email = citizenDataRef.current.email.trim().toLowerCase()
    const saved = savedProfileRef.current
    if (isPrivate) {
      // Stays in this browser until `callMint` sends it to private storage.
      const checked = validateCitizenProfileInput({ name, email })
      if (!checked.ok) throw new Error(checked.error)
      rememberPrivateSignup()
      trackCitizenProfileSubmitted({ signed_in: true })
      return { name: checked.name, email: checked.email, contactId: '' }
    }
    if (saved && saved.name === name && saved.email === email) return saved
    try {
      const stored = await submitNativeCitizenProfile({ name, email })
      subscribeToNetworkSignup(stored.email).catch((err) => {
        console.warn('ConvertKit signup failed (non-blocking):', err)
      })
      trackCitizenProfileSubmitted({ signed_in: true })
      savedProfileRef.current = stored
      return stored
    } catch (err) {
      trackCitizenProfileError({ error_type: classifyProfileError(err) })
      throw err
    }
  }, [isPrivate, subscribeToNetworkSignup])

  const pay = useCallback(async () => {
    if (payRunningRef.current || mintInFlightRef.current) return
    payRunningRef.current = true
    agreedWeiRef.current = renewalPriceWei
    setPayPending(true)
    setPayError(null)
    setAgreedToCondition(true)
    trackSignupStep('terms_accepted')
    try {
      const profile = await saveProfile()
      setCitizenData((prev) => ({
        ...prev,
        name: profile.name,
        email: profile.email,
        formResponseId: profile.contactId,
      }))
      const ready = await waitUntil(() => {
        const now = latest.current
        return Boolean(
          now.address &&
            now.account &&
            now.gasReady &&
            !now.held &&
            now.membership !== 'checking' &&
            now.citizenData.formResponseId === profile.contactId &&
            now.citizenData.name === profile.name
        )
      }, PAY_READY_TIMEOUT_MS)
      if (!ready) {
        throw new Error(
          latest.current.account
            ? 'This is taking longer than it should. Wait a moment and try again.'
            : WALLET_NOT_READY
        )
      }
      if (latest.current.membership === 'citizen' || latest.current.membership === 'expired') return
      await saveProgress()

      const { needsWallet, chain } = latest.current
      if (needsWallet) {
        await ensureWalletOnChain(latest.current.wallets, latest.current.address!, chain)
        // Privy reports the switch a moment after it happens, and the switch can
        // hand us a new account to sign with.
        await waitUntil(() => {
          const { wallets: current, address: owner } = latest.current
          const wallet = current.find((w) => w.address.toLowerCase() === owner?.toLowerCase())
          return !wallet || wallet.chainId === `eip155:${chain.id}`
        }, 4_000)
      }
      await latest.current.callMint()
    } catch (err) {
      console.error('Citizen checkout did not start:', err)
      setPayError(friendlyMintError(err))
    } finally {
      payRunningRef.current = false
      setPayPending(false)
    }
  }, [
    renewalPriceWei,
    saveProfile,
    saveProgress,
    setAgreedToCondition,
    setCitizenData,
    trackSignupStep,
  ])

  // The wait for card funds is bounded and drops `onrampSuccess` from the URL when
  // it ends, with or without a payment.
  const returningFromCard = router.query.onrampSuccess === 'true'
  useEffect(() => {
    if (!awaitingFunds || returningFromCard) return
    setAwaitingFunds(false)
    if (repaymentBlocked || onrampModalOpen) return
    setPayError(
      (prev) =>
        prev ??
        'Your funds have not arrived yet. If you already paid, wait a few minutes before you try again.'
    )
  }, [awaitingFunds, returningFromCard, repaymentBlocked, onrampModalOpen])

  // ===== What the screen shows =====

  // Someone who signed in with their own wallet stays signed in after it
  // disconnects. Privy makes wallets for everybody else, so those only need time.
  const [walletMissing, setWalletMissing] = useState(false)
  const usesOwnWallet = Boolean(
    privyUser?.wallet && !privyUser.wallet.walletClientType?.startsWith('privy')
  )
  const noWallet = authenticated && walletsReady && usesOwnWallet && !address && !wallets.length
  useEffect(() => {
    if (!noWallet) {
      setWalletMissing(false)
      return
    }
    const timer = setTimeout(() => setWalletMissing(true), 2_500)
    return () => clearTimeout(timer)
  }, [noWallet])

  // A returning citizen should not see a price before we recognise them. A
  // brand-new account cannot be a citizen, so it never waits.
  const signedIn = Boolean(authenticated || mockAddress)
  const createdAt = privyUser?.createdAt?.getTime()
  const isNewAccount = Boolean(createdAt && Date.now() - createdAt < NEW_ACCOUNT_MS)
  const [recogniseExpired, setRecogniseExpired] = useState(false)
  useEffect(() => {
    if (!signedIn) {
      setRecogniseExpired(false)
      return
    }
    const timer = setTimeout(() => setRecogniseExpired(true), RECOGNISE_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [signedIn])
  // Privy needs a moment to load. Someone it already knows waits for that
  // instead of being shown the sign-in buttons first.
  const [resuming, setResuming] = useState(false)
  useEffect(() => {
    if (privyReady || !hasPrivySession()) {
      setResuming(false)
      return
    }
    setResuming(true)
    const timer = setTimeout(() => setResuming(false), 6_000)
    return () => clearTimeout(timer)
  }, [privyReady])
  const recognising =
    (!signedIn && resuming) ||
    (signedIn && membership === 'checking' && !isNewAccount && !recogniseExpired && !walletMissing)

  const canPayFromWallet =
    !freeMint &&
    nativeBalanceWei !== undefined &&
    walletChain?.id === payChain?.id &&
    (discountQuote || renewalPriceWei !== null) &&
    estimatedGas > BigInt(0) &&
    Boolean(effectiveGasPrice) &&
    evaluateCheckoutBalance({
      balanceWei: nativeBalanceWei,
      freeMint: false,
      discountQuote,
      payWei: renewalPriceWei ?? BigInt(0),
      estimatedGas,
      effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
      isCrossChain,
      layerZeroTransferCostWei: LAYER_ZERO_TRANSFER_COST,
    }).sufficient

  // Checking the balance is quick and often ends in the funding sheet, so the
  // pay button carries it. The progress screen starts once there is progress.
  const progressView =
    checkoutProgressView &&
    checkoutProgressView.substate !== 'checking_balance' &&
    checkoutProgressView.substate !== 'verifying_invite'
      ? checkoutProgressView
      : null

  const mintedObjectUrl = useMemo(
    () => (mintedImageFile ? URL.createObjectURL(mintedImageFile) : null),
    [mintedImageFile]
  )
  useEffect(() => {
    return () => {
      if (mintedObjectUrl) URL.revokeObjectURL(mintedObjectUrl)
    }
  }, [mintedObjectUrl])
  const mintedImageUrl =
    mintedObjectUrl ??
    (mintedImageUri?.startsWith('ipfs://')
      ? `${IPFS_GATEWAY}${mintedImageUri.slice('ipfs://'.length)}`
      : mintedImageUri)

  const canResumeActivation = Boolean(
    effectiveUnresolvedPayment?.kind === 'discount_activation_failed' &&
      effectiveUnresolvedPayment.txHash
  )

  return {
    address,
    signedIn,
    recognising,
    accountLabel: privyUser?.email?.address || privyUser?.google?.email || address,
    signOut: logout,
    connectWallet: walletMissing ? () => connectWallet() : undefined,
    chains,
    chain: payChain,
    selectChain: setSelectedChain,
    membership,
    trackSignupStep,
    form: { citizenData, accountEmail, photo, setName, setEmail, setPhoto },
    privacy: {
      isPrivate,
      choices: privateChoices,
      setChoices: setPrivateChoices,
      freeMintUnavailable,
    },
    price: {
      invitePending,
      inviteCheckError,
      retryInviteCheck,
      freeMint,
      trialDays: freeMint ? trialInvite?.days ?? null : null,
      discountPercent: discountQuote ? discountQuote.discountBps / 10 : null,
      fullEth: discountQuote
        ? Number(ethers.utils.formatEther(discountQuote.fullPriceWei))
        : mintCostBreakdown.renewalEth,
      dueEth: discountQuote ? discountDueEth : mintCostBreakdown.renewalEth,
      networkFeeEth: discountQuote
        ? Number((effectiveGasPrice ?? BigInt(0)) * BigInt(21000)) / 1e18
        : mintCostBreakdown.gasEth,
      bridgeFeeEth: discountQuote ? 0 : mintCostBreakdown.bridgeEth,
      ethUsd: publicEthPrice ?? null,
      /** How much of a full price buys MOONEY, from 0 to 1. */
      mooneyShare,
      chainName: payChain?.name ?? 'Arbitrum',
      isLoading: invitePending || (!discountQuote && !freeMint && isLoadingRenewalPrice),
    },
    pay,
    payPending: payPending || isLoadingMint || (awaitingFunds && returningFromCard),
    awaitingFunds: awaitingFunds && returningFromCard,
    payError,
    canPayFromWallet: Boolean(canPayFromWallet),
    repaymentBlocked,
    progress: progressView,
    progressActions: {
      isBusy: isLoadingMint || isCheckingMembershipStatus,
      onCheckStatus: handleCheckMembershipStatus,
      onResumeActivation: canResumeActivation ? () => void callMint() : undefined,
      onRetryInviteCheck: invitePending && inviteCheckError ? retryInviteCheck : undefined,
    },
    result: mintComplete
      ? {
          name: citizenData.name,
          tokenId: mintedTokenId,
          imageUrl: mintedImageUrl,
          stakeToClaim,
          profileDelayed,
        }
      : null,
    fundingModal: {
      enabled: onrampModalOpen,
      setEnabled: setOnrampModalOpen,
      address: address ?? '',
      selectedChain: onrampChain,
      ethAmount: requiredEthAmount,
      isWaitingForGasEstimate: isLoadingGasEstimate,
      context: 'citizen',
      defaultProvider: onrampProvider,
      agreed: agreedToCondition,
      selectedWallet,
      onExit: () => setIsLoadingMint(false),
      onBeforeNavigate: saveProgress,
      onMoonPayBeforeOpen: saveProgress,
      checkBalanceSufficient,
      refetchBalance: refetchNativeBalance,
      onBalanceSufficient: () => {
        setOnrampModalOpen(false)
        void callMint()
      },
      onProviderChange: handleOnrampProvider,
    },
  }
}

export type CitizenCheckout = ReturnType<typeof useCitizenCheckout>
