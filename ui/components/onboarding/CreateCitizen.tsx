import { XMarkIcon } from '@heroicons/react/24/outline'
import { Options } from '@layerzerolabs/lz-v2-utilities'
import { waitForMessageReceived } from '@layerzerolabs/scan-client'
import { getAccessToken } from '@privy-io/react-auth'
import confetti from 'canvas-confetti'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CROSS_CHAIN_MINT_ADDRESSES,
  LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID,
  CK_NETWORK_SIGNUP_FORM_ID,
  CK_NETWORK_SIGNUP_TAG_ID,
  DEFAULT_CHAIN_V5,
  IPFS_GATEWAY,
} from 'const/config'
import { ethers } from 'ethers'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
} from 'react'
import toast from 'react-hot-toast'
import {
  prepareContractCall,
  prepareTransaction,
  readContract,
  sendAndConfirmTransaction,
  waitForReceipt,
} from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import useWindowSize from '../../lib/team/use-window-size'
import {
  classifyMintError,
  classifyProfileError,
  setIsCitizen,
  trackBeginCheckout,
  trackCitizenInAppAction,
  trackCitizenInAppBrowser,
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
import {
  refreshOwnProfile,
  rememberPrivateSignup,
  saveSignup,
  waitForLinkedProfile,
} from '@/lib/citizen/privateProfile/client'
import {
  PLACEHOLDER_IMAGE_FILENAME,
  placeholderMintFields,
} from '@/lib/citizen/privateProfile/shared'
import { probeCitizen } from '@/lib/citizen/probeCitizen'
import { peekCitizenReferral, takeCitizenReferral } from '@/lib/citizen/referral'
import { referrerFromToken } from '@/lib/citizen/referralTrial'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'
import { useOnrampInitialStage } from '@/lib/coinbase/useOnrampInitialStage'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import useSubscribe from '@/lib/convert-kit/useSubscribe'
import useTag from '@/lib/convert-kit/useTag'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import {
  clearAiPortraitReady,
  markAiPortraitReady,
  decideImageResumeAction,
  getGenerationSourceImage,
  getReviewPreviewFile,
  hasAiPortraitImage,
  isAiPortraitReady,
  isGeneratedAiPortraitFile,
  isUsableAiPortrait,
  restoredCitizenImageLooksLikeAi,
} from '@/lib/image-generator/citizenOnboardingImage'
import {
  clearPendingImageJob,
  isPendingImageJobStale,
  readPendingImageJob,
} from '@/lib/image-generator/pendingImageJob'
import { resumePendingComfyJob } from '@/lib/image-generator/pollComfyImageJob'
import useImageGenerator from '@/lib/image-generator/useImageGenerator'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import {
  buildCheckoutProgressView,
  clearUnresolvedCheckoutPayment,
  evaluateCheckoutBalance,
  matchesSavedDiscountPayment,
  readUnresolvedCheckoutPayment,
  runPostMintNonCriticalTasks,
  shouldBlockRepayment,
  writeUnresolvedCheckoutPayment,
  type CheckoutProgressSubstate,
  type DiscountQuote,
  type SavedDiscountPayment,
  type UnresolvedCheckoutPayment,
} from '@/lib/onboarding/citizenCheckoutState'
import {
  clearProfileDraftSession,
  extractPrivyUserEmail,
  readProfileDraftFromSession,
  submitNativeCitizenProfile,
  validateCitizenProfileInput,
  writeProfileDraftToSession,
  type CitizenProfileDraft,
} from '@/lib/onboarding/citizenProfile'
import {
  estimateGasWithAPI,
  applyGasBuffer,
  buildCitizenProfileMintFields,
  type CitizenProfileMintFields,
  extractTokenIdFromReceipt,
  DEFAULT_CITIZEN_IMAGE_PATH,
  loadDefaultImageFile,
} from '@/lib/onboarding/shared-utils'
import {
  rememberCitizenOnrampProvider,
  readCitizenOnrampProvider,
} from '@/lib/onramp/citizenOnrampProvider'
import { OnrampProvider } from '@/lib/onramp/providerSelection'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { arbitrum, base, ethereum, sepolia, arbitrumSepolia } from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import {
  checkoutProfileTuple,
  citizenCheckoutMintCall,
  resolveCitizenCheckout,
  useCitizenCheckoutLive,
  useCrossChainCheckoutLive,
  quoteMinMooneyOut,
  unlockedStakeFromReceipt,
  usePublicYearEth,
  walletPaymentForTreasury,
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
  renameFile,
  fileToBase64,
  base64ToFile,
  isSerializedFile,
  SerializedFile,
} from '@/lib/utils/files'
import { useClientHydrated } from '@/lib/utils/hooks/useClientHydrated'
import { useFormCache } from '@/lib/utils/hooks/useFormCache'
import { compressImageForStorage } from '@/lib/utils/images'
import InvitedBy from '@/components/referral/InvitedBy'
import NetworkSelector from '@/components/thirdweb/NetworkSelector'
import CitizenABI from '../../const/abis/Citizen.json'
import CrossChainMinterABI from '../../const/abis/CrossChainMinter.json'
import Container from '../layout/Container'
import ContentLayout from '../layout/ContentLayout'
import { ExpandedFooter } from '../layout/ExpandedFooter'
import { Steps } from '../layout/Steps'
import { FundOnrampModal } from '../onramp/FundOnrampModal'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { CitizenCheckoutProgress } from './CitizenCheckoutProgress'
import {
  CitizenImageGenerationProgress,
  computeProgressPct,
  PHASE_LABELS,
  type ImageGenProgressSnapshot,
} from './CitizenImageGenerationProgress'
import { ImageGenerator } from './CitizenImageGenerator'
import CitizenProfileStep from './CitizenProfileStep'
import { CitizenWelcomePortraitModal } from './CitizenWelcomePortraitModal'
import { DataOverview } from './DataOverview'
import InAppBrowserNotice from './InAppBrowserNotice'
import { PrivateSignupChoices, PrivateSignupNotice } from './PrivateSignupChoices'
import { TermsCheckbox } from './TermsCheckbox'

/**
 * CreateCitizen Component
 *
 * Component Structure:
 * 1. Context & Constants
 * 2. State Declarations (Form, Loading, Onramp, Gas)
 * 3. Refs
 * 4. Utilities & Custom Hooks
 * 5. Computed Values (useMemo)
 * 6. Internal Helper Functions
 * 7. Event Handlers & Callbacks
 * 8. Side Effects (grouped by purpose)
 * 9. JSX Render
 */

// Celebratory confetti burst for the citizen welcome screen (space palette).
function fireCelebrationConfetti() {
  if (typeof window === 'undefined') return
  const colors = ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2']
  const fire = (originY: number, particleCount: number, spread: number) =>
    confetti({
      particleCount,
      spread,
      origin: { y: originY },
      shapes: ['circle', 'star'],
      colors,
    })
  fire(0.6, 160, 100)
  setTimeout(() => fire(0.7, 120, 120), 250)
  setTimeout(() => fire(0.5, 100, 90), 550)
}

const ANONYMOUS_FORM_CACHE_KEY = 'CreateCitizenCacheV1'
const RESUME_STAGE_SESSION_KEY = 'CreateCitizen_resumeStage'
const CROPPED_IMAGE_SESSION_KEY = 'CreateCitizen_croppedImage'
const INPUT_IMAGE_SESSION_KEY = 'CreateCitizen_inputImage'
const DISCOUNT_PAYMENT_SESSION_KEY = 'CreateCitizen_discountPayment'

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
function formatEthAmount(eth: number): string {
  if (!Number.isFinite(eth) || eth <= 0) return '0'
  if (eth >= 0.01) return eth.toFixed(4).replace(/\.?0+$/, '')
  return eth.toFixed(6).replace(/\.?0+$/, '')
}

function clearResumeStageSession() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(RESUME_STAGE_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

function clearPendingProfileSession() {
  clearProfileDraftSession()
  clearResumeStageSession()
}

function readSerializedImageFromSession(key: string): SerializedFile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return isSerializedFile(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeSerializedImageToSession(key: string, serialized: SerializedFile) {
  if (typeof window === 'undefined') return
  const payload = JSON.stringify(serialized)
  try {
    sessionStorage.setItem(key, payload)
  } catch {
    // Quota exceeded: the full-size input image is the least critical thing to
    // keep, so evict it and retry the (critical) cropped image / current write.
    try {
      if (key !== INPUT_IMAGE_SESSION_KEY) {
        sessionStorage.removeItem(INPUT_IMAGE_SESSION_KEY)
        sessionStorage.setItem(key, payload)
      }
    } catch {
      /* give up silently — restore will fall back to resuming the comfy job */
    }
  }
}

function clearSessionImageSnapshots() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(CROPPED_IMAGE_SESSION_KEY)
    sessionStorage.removeItem(INPUT_IMAGE_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Wipe every localStorage key that backs the onboarding wizard so a "Start over"
 * truly survives a reload. Covers the anonymous cache and any wallet-scoped
 * variants (`CreateCitizenCacheV1_<address>`).
 */
function clearAnonymousFormCache() {
  if (typeof window === 'undefined') return
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(ANONYMOUS_FORM_CACHE_KEY))
      .forEach((key) => localStorage.removeItem(key))
  } catch {
    /* ignore */
  }
}

function restoreAnonymousFormCache(): {
  stage?: number
  formData?: any
  timestamp?: number
} | null {
  if (typeof window === 'undefined') return null
  try {
    const stored = localStorage.getItem(ANONYMOUS_FORM_CACHE_KEY)
    if (!stored) return null
    const parsed = JSON.parse(stored)
    if (parsed?.formData) return parsed
    if (parsed?.citizenData || parsed?.stage !== undefined) {
      const { stage, timestamp, ...formData } = parsed
      return { stage, formData, timestamp }
    }
  } catch {
    /* ignore */
  }
  return null
}

/** Client-only: restore wizard step after Privy remount (must not run during SSR). */
function restoreWizardStageFromSession(): number {
  const pendingDraft = readProfileDraftFromSession()
  if (pendingDraft?.pendingSubmit) return 1
  const resume = sessionStorage.getItem(RESUME_STAGE_SESSION_KEY)
  if (resume !== '2') return 0
  const anon = restoreAnonymousFormCache()
  const formData = anon?.formData || anon
  if (formData?.citizenData?.name) return 2
  return 1
}

type PrivateChoices = { isPublic: boolean; newsletter: boolean }
const NO_CHOICES: PrivateChoices = { isPublic: false, newsletter: false }

// lzReceive runs CitizenCheckout.mint (citizen mint + MOONEY swap): ~510k gas on Arbitrum.
const LZ_RECEIVE_GAS_LIMIT = 900000

export default function CreateCitizen({
  selectedChain,
  setSelectedTier,
  freeMintProp,
  inviteToken,
  priceEth,
  priceUsd,
  priceDisclosure,
  // Europe: the profile goes to private storage and the NFT gets a placeholder.
  isPrivate = false,
  statedCountry = null,
  // An invite link was opened, but free and discounted signup isn't offered here.
  inviteUnavailable = false,
}: any) {
  // ===== Context & Constants =====
  const router = useRouter()
  const { setSelectedChain } = useContext(ChainContextV5)
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { seedCitizen } = useContext(CitizenContext)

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
  // In test mode (Cypress), use mock address from window if available
  const mockAddress = typeof window !== 'undefined' && (window as any).__CYPRESS_MOCK_ADDRESS__
  const address = account?.address || mockAddress
  const { authenticated, isGuest, login, user: privyUser } = usePrivyAccount()
  const isClientHydrated = useClientHydrated()

  // Form state caching - needs to be defined before useOnrampInitialStage
  const { cache, setCache, clearCache, restoreCache } = useFormCache<{
    stage: number
    citizenData: CitizenData
    citizenImage: SerializedFile | null
    inputImage: SerializedFile | null
    croppedInputImage: SerializedFile | null
    agreedToCondition: boolean
    selectedChainSlug: string
    privateChoices?: PrivateChoices
  }>('CreateCitizenCacheV1', address)

  // Import JWT utilities to get original address
  const { getAddressFromJWT } = useOnrampJWT()

  const restoreCacheRef = useRef(restoreCache)
  useEffect(() => {
    restoreCacheRef.current = restoreCache
  }, [restoreCache])

  const getCachedForm = useCallback((addressOverride?: string) => {
    return restoreCacheRef.current(addressOverride)
  }, [])

  const restoredStage = useOnrampInitialStage(address, getCachedForm, 0, 2, getAddressFromJWT)

  // ===== State: Form State =====
  // Stage 0 is the optional photo step, reached from checkout. New citizens start
  // on the profile (stage 1). Session restore runs in useEffect so SSR matches.
  const [stage, setStage] = useState<number>(1)
  const [lastStage, setLastStage] = useState<number>(0)
  const [inputImage, setInputImage] = useState<File>()
  const [citizenImage, setCitizenImage] = useState<any>()
  // The user's own cropped upload, kept so they can fall back to it on the
  // Review step ("Use my photo instead") without re-cropping.
  const [croppedInputImage, setCroppedInputImage] = useState<File>()
  // Preserves the last completed AI portrait when the user switches to "Use my
  // photo instead" so they can restore it without regenerating.
  const [savedAiImage, setSavedAiImage] = useState<File | undefined>()
  const [citizenData, setCitizenData] = useState<CitizenData>({
    name: '',
    email: '',
    description: '',
    location: '',
    view: 'public',
    discord: '',
    website: '',
    twitter: '',
    formResponseId: '',
  })
  const [privateChoices, setPrivateChoices] = useState<PrivateChoices>(NO_CHOICES)
  // This wallet would mint free elsewhere. Say so rather than charge it quietly.
  const [freeMintUnavailable, setFreeMintUnavailable] = useState(false)
  // Everything that reaches a contract or an RPC provider uses these, never
  // `citizenData` directly.
  const mintName = isPrivate ? placeholderMintFields().name : citizenData.name
  const mintFormId = isPrivate ? placeholderMintFields().formId : citizenData.formResponseId
  const resolveMintFields = useCallback(
    async (): Promise<CitizenProfileMintFields> =>
      isPrivate ? placeholderMintFields() : buildCitizenProfileMintFields(citizenData),
    [isPrivate, citizenData]
  )
  const [agreedToCondition, setAgreedToConditionRaw] = useState<boolean>(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const setAgreedToCondition = useCallback((value: boolean) => {
    setAgreedToConditionRaw(value)
  }, [])

  // ===== State: Loading State =====
  const [isLoadingMint, setIsLoadingMint] = useState<boolean>(false)
  const [checkoutSubstate, setCheckoutSubstate] = useState<CheckoutProgressSubstate | null>(null)
  const [activeTxHash, setActiveTxHash] = useState<string | undefined>(undefined)
  const [activeTxChainId, setActiveTxChainId] = useState<number | undefined>(undefined)
  const [unresolvedPayment, setUnresolvedPayment] = useState<UnresolvedCheckoutPayment | null>(null)
  const [isCheckingMembershipStatus, setIsCheckingMembershipStatus] = useState<boolean>(false)
  const lastMintedImageRef = useRef<{ address: string; uri: string; file: File | null } | null>(
    null
  )
  const getMintedImageForAddress = useCallback((addr: string | undefined) => {
    if (!addr || !lastMintedImageRef.current) return null
    return lastMintedImageRef.current.address.toLowerCase() === addr.toLowerCase()
      ? lastMintedImageRef.current
      : null
  }, [])
  // Celebration & welcome experience shown after a successful mint.
  const [mintComplete, setMintComplete] = useState<boolean>(false)
  const [mintedTokenId, setMintedTokenId] = useState<string | null>(null)
  const [mintedCitizen, setMintedCitizen] = useState<any>(null)
  // Exact image file / IPFS URI written on-chain during mint (or updated explicitly
  // via the welcome portrait studio), isolated from any leftover pre-checkout jobs.
  const [mintedImageFile, setMintedImageFile] = useState<File | null>(null)
  const [mintedImageUri, setMintedImageUri] = useState<string | null>(null)
  const [stakeToClaim, setStakeToClaim] = useState(false)
  const [isImageGenerating, setIsImageGenerating] = useState(false)
  const [imageGenProgress, setImageGenProgress] = useState<ImageGenProgressSnapshot | null>(null)
  const [regenElapsedMs, setRegenElapsedMs] = useState(0)
  const wasRegeneratingRef = useRef(false)
  const [isLoadingGasEstimate, setIsLoadingGasEstimate] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null)
  const [profileResetKey, setProfileResetKey] = useState(0)
  const [hasPendingImageJob, setHasPendingImageJob] = useState(false)
  const processingPendingProfileRef = useRef(false)
  const hasRestoredInProgressFlowRef = useRef(false)
  const hasRestoredFromSessionRef = useRef(false)
  const hasRestoredWizardArtifactsRef = useRef(false)

  useEffect(() => {
    if (!isClientHydrated || restoredStage === 0) return
    startTransition(() => setStage(restoredStage))
  }, [isClientHydrated, restoredStage])

  // Sync freeMint state when freeMintProp becomes available. An invite token
  // is not itself a free mint; the eligibility check decides that.
  useEffect(() => {
    if (freeMintProp && !inviteToken) {
      setFreeMint(true)
    }
  }, [freeMintProp, inviteToken])

  // ===== State: Onramp State =====
  const [onrampModalOpen, setOnrampModalOpen] = useState(false)
  const [requiredEthAmount, setRequiredEthAmount] = useState(0)
  const inviterWallet = referrerFromToken(inviteToken)
  const [freeMint, setFreeMint] = useState(false)
  // Set for a free-trial invite. The trial mint needs a one-time approval for
  // `operator` (MoonDAO's relayer) so it can shorten the first year.
  const [trialInvite, setTrialInvite] = useState<{ days: number; operator: string } | null>(null)
  const [discountQuote, setDiscountQuote] = useState<DiscountQuote | null>(null)
  const [resolvedInviteToken, setResolvedInviteToken] = useState<string | null>(null)
  const invitePending = Boolean(inviteToken) && resolvedInviteToken !== inviteToken
  // Set when the invite eligibility check could not complete (network error,
  // timeout, rate limit, 5xx). The invite stays pending so a valid link is never
  // shown as a full-price mint, but the button turns into a retry instead of
  // sitting on "Checking invite..." forever.
  const [inviteCheckError, setInviteCheckError] = useState<string | null>(null)
  const [inviteCheckNonce, setInviteCheckNonce] = useState(0)
  const retryInviteCheck = useCallback(() => setInviteCheckNonce((n) => n + 1), [])
  // Keeps a confirmed discount payment across a failed mint response so a retry
  // does not charge the recipient a second time. Also written to sessionStorage
  // so a refresh during the sponsored mint reuses the same transfer. Cleared once
  // that payment is refunded or the price quote changes.
  const discountPaymentRef = useRef<SavedDiscountPayment | null>(null)

  // ===== State: Gas Estimation =====
  const [estimatedGas, setEstimatedGas] = useState<bigint>(BigInt(0))
  const [renewalPriceWei, setRenewalPriceWei] = useState<bigint | null>(null)
  const [stakeIncluded, setStakeIncluded] = useState(false)
  const checkoutLive = useCitizenCheckoutLive()
  const [isLoadingRenewalPrice, setIsLoadingRenewalPrice] = useState(false)

  // ===== Refs =====
  const hasRestoredFormDataRef = useRef(false)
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
  const imagesRestoredRef = useRef(false)
  // False when a restored onramp cache had no photo, so auto-mint doesn't wait
  // for images that will never arrive.
  const cachedFormHasImageRef = useRef(true)
  const agreedToConditionRef = useRef(agreedToCondition)
  const citizenDataRef = useRef(citizenData)
  const citizenImageRef = useRef(citizenImage)
  const inputImageRef = useRef(inputImage)
  const croppedInputImageRef = useRef(croppedInputImage)
  const stageRef = useRef(stage)
  const selectedChainSlugRef = useRef(selectedChainSlug)

  // ===== Utilities =====

  // ===== Custom Hooks =====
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

  const { isMobile } = useWindowSize()

  const subscribeToNetworkSignup = useSubscribe(CK_NETWORK_SIGNUP_FORM_ID)
  const tagToNetworkSignup = useTag(CK_NETWORK_SIGNUP_TAG_ID)

  const {
    nativeBalance,
    nativeBalanceWei,
    walletChain,
    refetch: refetchNativeBalance,
    fetchFreshBalance,
  } = useNativeBalance()

  // Hook for regenerating AI images from Review step
  const {
    generateImage: regenerateAIImage,
    isLoading: isRegenerating,
    phase: regenPhase,
  } = useImageGenerator('/api/image-gen/citizen-image', croppedInputImage, (file: File) => {
    setCitizenImage(file)
  })

  const handleImageGenProgress = useCallback((snapshot: ImageGenProgressSnapshot | null) => {
    setImageGenProgress(snapshot)
  }, [])

  const runImageJobPolling = useCallback(
    (sourceImage: File | undefined) => {
      if (isPrivate) return Promise.resolve()
      setIsImageGenerating(true)
      setHasPendingImageJob(true)
      const start = Date.now()
      const elapsedTimer = setInterval(() => {
        setImageGenProgress((prev) => {
          const phase = prev?.phase ?? 'queued'
          const elapsed = Date.now() - start
          return {
            phase,
            elapsedMs: elapsed,
            progressPct: computeProgressPct(phase, elapsed),
            phaseLabel: PHASE_LABELS[phase] ?? 'Creating your AI image…',
            tipIndex: prev?.tipIndex ?? 0,
          }
        })
      }, 250)

      return resumePendingComfyJob(
        {
          setPhase: (phase) => {
            const elapsed = Date.now() - start
            setImageGenProgress({
              phase,
              elapsedMs: elapsed,
              progressPct: computeProgressPct(phase, elapsed),
              phaseLabel: PHASE_LABELS[phase] ?? 'Creating your AI image…',
              tipIndex: 0,
            })
          },
          setImage: (file) => setCitizenImage(file),
          setError: (msg) => console.warn('[CreateCitizen] image resume:', msg),
        },
        sourceImage
      ).finally(() => {
        clearInterval(elapsedTimer)
        setIsImageGenerating(false)
        setHasPendingImageJob(false)
        setImageGenProgress(null)
      })
    },
    [isPrivate]
  )

  const restartImageGeneration = useCallback(
    async (sourceImage: File) => {
      if (isPrivate) return
      clearAiPortraitReady()
      setCitizenImage(undefined)
      setIsImageGenerating(true)
      setHasPendingImageJob(true)
      try {
        await regenerateAIImage(sourceImage)
      } finally {
        setIsImageGenerating(false)
        setHasPendingImageJob(false)
      }
    },
    [regenerateAIImage, isPrivate]
  )

  // Progress for Review: Design-step generator (hidden mount) or Review regeneration hook.
  const activeImageGenProgress = useMemo((): ImageGenProgressSnapshot | null => {
    if (imageGenProgress) return imageGenProgress
    if (!isRegenerating) return null
    return {
      phase: regenPhase,
      elapsedMs: regenElapsedMs,
      progressPct: computeProgressPct(regenPhase, regenElapsedMs),
      phaseLabel: PHASE_LABELS[regenPhase] ?? 'Creating your AI image…',
      tipIndex: 0,
    }
  }, [imageGenProgress, isRegenerating, regenPhase, regenElapsedMs])

  const hasAiPortrait = isUsableAiPortrait(citizenImage, croppedInputImage, isAiPortraitReady())

  const isAwaitingAiPortrait = isImageGenerating || hasPendingImageJob

  const keepImageGeneratorMounted = stage === 0 || isImageGenerating || hasPendingImageJob

  // ===== Computed Values =====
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
  const { data: totalMintUsd, isLoading: isLoadingTotalMintUsd } = useETHPrice(
    mintCostBreakdown.totalEth,
    'ETH_TO_USD'
  )

  const discountDueEth = discountQuote ? Number(ethers.utils.formatEther(discountQuote.dueWei)) : 0

  // Card once the fiat onramp is opened or the visitor returns from it.
  // Crypto otherwise. Read at event time; a later onramp does not rewrite
  // begin_checkout that already went out as crypto.
  useEffect(() => {
    if (router.isReady && router.query.onrampSuccess === 'true') {
      paidWithCardRef.current = true
    }
  }, [router.isReady, router.query.onrampSuccess])

  useEffect(() => {
    if (!isClientHydrated || !router.isReady) return
    // Design (stage 0) is the optional photo step, opened from checkout.
    if (stage === 0) trackSignupStep('design_step')
    if (stage === 1) {
      // Profile is the first render; a restored checkout should not also count it.
      if (router.query.onrampSuccess === 'true') return
      if (restoreWizardStageFromSession() === 2) return
      trackSignupStep('profile_step')
    }
    if (stage === 2) trackSignupStep('review_step')
  }, [isClientHydrated, router.isReady, router.query.onrampSuccess, stage, trackSignupStep])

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

  // begin_checkout + Meta InitiateCheckout: once, when Checkout (stage 2) is
  // showing and the price is known. Not on /citizen load.
  useEffect(() => {
    if (stage !== 2 || citizenCheckoutTracked.current || !checkoutQuote) return
    citizenCheckoutTracked.current = true
    trackBeginCheckout({
      plan: 'citizen',
      payment_method: paidWithCardRef.current ? 'card' : 'crypto',
      value_eth: checkoutQuote.valueEth,
      value: checkoutQuote.valueUsd,
    })
  }, [stage, checkoutQuote])

  const discountFullEth = discountQuote
    ? Number(ethers.utils.formatEther(discountQuote.fullPriceWei))
    : 0

  const isLoadingMintCosts = invitePending
    ? true
    : discountQuote
    ? false
    : freeMint
    ? false
    : isLoadingRenewalPrice ||
      isLoadingGasEstimate ||
      isLoadingRenewalUsd ||
      isLoadingTotalMintUsd ||
      !renewalPriceWei

  // ===== Internal Helper Functions =====

  // Persisted images are JPEG-compressed so the cache survives the storage quota
  // across a Privy sign-in navigation. Full-resolution copies stay in React state
  // for the active session; this only affects what we can restore after a remount.
  const serializeForStorage = useCallback(async (file: File | undefined | null) => {
    if (!file) return null
    try {
      const compressed = (await compressImageForStorage(file)) as File
      return await fileToBase64(compressed)
    } catch {
      return null
    }
  }, [])

  const serializeCacheData = useCallback(async () => {
    const serializedCitizenImage = await serializeForStorage(citizenImage)
    const serializedInputImage = await serializeForStorage(inputImage)
    const serializedCroppedInputImage = await serializeForStorage(croppedInputImage)
    return {
      stage,
      citizenData,
      citizenImage: serializedCitizenImage,
      inputImage: serializedInputImage,
      croppedInputImage: serializedCroppedInputImage,
      agreedToCondition,
      selectedChainSlug: discountQuote ? defaultChainSlug : selectedChainSlug,
      privateChoices,
    }
  }, [
    privateChoices,
    stage,
    citizenData,
    citizenImage,
    inputImage,
    croppedInputImage,
    agreedToCondition,
    discountQuote,
    defaultChainSlug,
    selectedChainSlug,
    serializeForStorage,
  ])

  const restoreImageFromCache = useCallback(
    (imageData: SerializedFile | string | null, setImage: Function, imageName: string) => {
      if (!imageData) return false
      if (isSerializedFile(imageData)) {
        setImage(base64ToFile(imageData))
        return true
      }
      return false
    },
    []
  )

  const handleCrop = useCallback(
    async (file: File | undefined) => {
      setCroppedInputImage(file)
      if (!file) {
        try {
          sessionStorage.removeItem(CROPPED_IMAGE_SESSION_KEY)
          const cacheData = await serializeCacheData()
          setCache({ ...cacheData, croppedInputImage: null }, stage)
        } catch (err) {
          console.warn('[CreateCitizen] Failed to clear cropped image:', err)
        }
        return
      }
      try {
        // Compress so this reliably fits in sessionStorage (the cropped image is
        // the critical artifact for restore + "Use my photo" after Privy returns).
        const serialized = await serializeForStorage(file)
        if (serialized) {
          writeSerializedImageToSession(CROPPED_IMAGE_SESSION_KEY, serialized)
        }
        const cacheData = await serializeCacheData()
        setCache({ ...cacheData, croppedInputImage: serialized }, stage)
      } catch (err) {
        console.warn('[CreateCitizen] Failed to persist cropped image:', err)
      }
    },
    [stage, setCache, serializeCacheData, serializeForStorage]
  )

  const executeFreeMint = useCallback(
    async (
      imageIpfsHash: string,
      profile: CitizenProfileMintFields,
      paymentTxHash?: string,
      inviteTokenOverride?: string
    ) => {
      if (isPrivate)
        throw new Error('Free and discounted signup is not available in your region yet.')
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
          toast('Approve MoonDAO to set up your free trial.')
          try {
            await sendAndConfirmTransaction({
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
          res = await postMint()
        }
      }
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Mint failed' }))
        console.error(errorData)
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
      onOriginConfirmed?: (txHash: string) => void
    ) => {
      if (!account) {
        throw new Error('Please sign in to continue.')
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
      const originReceipt: any = await sendAndConfirmTransaction({
        transaction,
        account,
      })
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
      profile: CitizenProfileMintFields,
      onPaymentConfirmed?: (txHash: string) => void
    ) => {
      if (!account) {
        throw new Error('Please sign in to continue.')
      }

      const treasury = BigInt(cost)
      const checkout = await resolveCitizenCheckout(selectedChain)
      const useCheckout = Boolean(checkout)
      const pay = useCheckout ? await walletPaymentForTreasury(selectedChain, treasury) : treasury
      const profileTuple = checkoutProfileTuple({
        to: address,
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
      // A referral link pays the referrer from the MOONEY quarter, so the
      // slippage floor is quoted on the smaller swap. If the contract rejects
      // the referrer (not a citizen), the swap only gets bigger and the floor
      // still holds. V1 ignores referrals.
      const referrer = checkout?.isV2 ? peekCitizenReferral(address) : undefined
      let swapWei = pay > treasury ? pay - treasury : BigInt(0)
      if (referrer && swapWei > BigInt(0)) {
        const referralBps = BigInt(
          (await readContract({
            contract: checkout!.contract,
            method: 'referralBps' as string,
            params: [],
          })) as any
        )
        swapWei -= (pay * referralBps) / BigInt(1000)
      }
      const minMooneyOut =
        swapWei > BigInt(0) ? await quoteMinMooneyOut(selectedChain, swapWei) : BigInt(1)
      const transaction = useCheckout
        ? await prepareContractCall({
            contract: checkout!.contract,
            ...citizenCheckoutMintCall(checkout!, profileTuple, minMooneyOut, referrer),
            value: pay,
          })
        : await prepareContractCall({
            contract: citizenContract,
            method: 'mintTo' as string,
            params: profileTuple,
            value: treasury,
          })

      const receipt = await sendAndConfirmTransaction({
        transaction,
        account,
      })
      if (receipt?.transactionHash) {
        onPaymentConfirmed?.(receipt.transactionHash)
      }
      const unlocked = unlockedStakeFromReceipt(receipt)
      if (unlocked && unlocked > BigInt(0)) {
        if (address) rememberUnlockedCitizenshipMooney(address, unlocked)
        setStakeToClaim(true)
      }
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
      const citizenName = citizenData.name
      if (isPrivate && !privateChoices.isPublic) keepNameOutOfLinks(mintedTokenId)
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
      const city = citizenData.location?.trim()
      const seeded = isPrivate
        ? {
            bio: citizenData.description || '',
            location: city ? JSON.stringify({ name: city }) : '',
            website: '',
            discord: '',
            twitter: '',
            view: privateChoices.isPublic ? 'public' : 'private',
          }
        : profile
      const normalizedCitizen = {
        id: numericTokenId,
        metadata: {
          id: numericTokenId,
          uri: '',
          name: citizenName,
          description: seeded.bio,
          image: imageURI,
          animation_url: '',
          external_url: '',
          attributes: [
            { trait_type: 'location', value: seeded.location },
            { trait_type: 'website', value: seeded.website },
            { trait_type: 'discord', value: seeded.discord },
            { trait_type: 'twitter', value: seeded.twitter },
            { trait_type: 'instagram', value: '' },
            { trait_type: 'linkedin', value: '' },
            { trait_type: 'view', value: seeded.view },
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
      setMintedCitizen(normalizedCitizen)
      const mintedForAddress = getMintedImageForAddress(address)
      setMintedImageFile(mintedImage ?? mintedForAddress?.file ?? null)
      setMintedImageUri(imageURI || mintedForAddress?.uri || null)
      // Stop any leftover pre-checkout background generation so it cannot race
      // or overwrite the portrait that was actually minted on-chain.
      setIsImageGenerating(false)
      setHasPendingImageJob(false)

      // Celebrate: show the welcome experience (including optional portrait creation)
      // and fire confetti.
      setMintComplete(true)
      fireCelebrationConfetti()

      // Flag the dashboard tour for this device. Backs up the ?tour=1 query in
      // case the citizen closes the tab on the welcome screen or the redirect
      // loses the query. Renewals don't pass through here, so they never set it.
      try {
        localStorage.setItem('dashboardTourPending', '1')
      } catch {}

      // Clear the onboarding form cache (the citizen cache was just seeded).
      clearCache()
      clearPendingProfileSession()
      clearPendingImageJob()
      clearSessionImageSnapshots()
      clearAiPortraitReady()

      // Run non-critical post-mint side effects in the background without ever
      // throwing out of handlePostMint.
      // The checkout already paid any referrer. Forget them, so a second mint in
      // this tab is not credited too.
      takeCitizenReferral(address)
      if (isPrivate) {
        // No announcement and no mailing-list tag. The server moves the saved
        // profile onto the new token; if that lags, the next visit finishes it.
        void waitForLinkedProfile().then((linked) => {
          if (linked) return refreshOwnProfile(address)
          toast('Your citizenship is active. Your profile may take a few minutes to appear.')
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
      citizenData.description,
      citizenData.location,
      mintFormId,
      isPrivate,
      privateChoices.isPublic,
      address,
      clearCache,
      seedCitizen,
    ]
  )

  // ===== Event Handlers & Callbacks =====

  // Gas Estimation Handler. Returns the buffered gas estimate (and also stores
  // it in state) so callers can use the value immediately without waiting for a
  // re-render — important right after sign-in, when the gas-estimation effect
  // may not have run yet.
  const estimateMintGas = useCallback(async (): Promise<bigint | undefined> => {
    if (!account || !address || !citizenData.name) {
      return undefined
    }

    setIsLoadingGasEstimate(true)

    try {
      const cost: any = await readContractWithRetry({
        contract: citizenContract,
        method: 'getRenewalPrice' as string,
        params: [address, 365 * 24 * 60 * 60],
      })

      const treasuryWei = BigInt(String(cost))
      const payWei = await walletPaymentForTreasury(DEFAULT_CHAIN_V5, treasuryWei)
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
            mintName,
            '',
            'ipfs://placeholder',
            '',
            '',
            '',
            '',
            'public',
            mintFormId || '0000',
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
                  name: mintName,
                  bio: '',
                  image: 'ipfs://placeholder',
                  location: '',
                  discord: '',
                  twitter: '',
                  website: '',
                  viewData: 'public',
                  formId: mintFormId || '0000',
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
                mintName,
                '',
                'ipfs://placeholder',
                '',
                '',
                '',
                '',
                'public',
                mintFormId || '0000',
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
    citizenData.name,
    mintName,
    mintFormId,
    citizenContract,
    crossChainMintContract,
    selectedChain,
    isCrossChain,
    LAYER_ZERO_TRANSFER_COST,
    selectedChainSlug,
    defaultChainSlug,
  ])

  const applyCachedFormImages = useCallback((formData: any): { cropped?: File; input?: File } => {
    if (!formData) return {}
    let cropped: File | undefined
    let input: File | undefined
    if (formData.croppedInputImage && isSerializedFile(formData.croppedInputImage)) {
      cropped = base64ToFile(formData.croppedInputImage)
      setCroppedInputImage(cropped)
    }
    if (formData.inputImage && isSerializedFile(formData.inputImage)) {
      input = base64ToFile(formData.inputImage)
      setInputImage(input)
    }
    if (formData.citizenImage && isSerializedFile(formData.citizenImage)) {
      const restoredCitizenImage = base64ToFile(formData.citizenImage)
      setCitizenImage(restoredCitizenImage)
      // File object identity is meaningless after base64 restore — only a
      // Comfy job filename (not the crop's own name/bytes) is a finished portrait.
      const crop = isSerializedFile(formData.croppedInputImage)
        ? formData.croppedInputImage
        : undefined
      if (restoredCitizenImageLooksLikeAi(formData.citizenImage, crop)) {
        markAiPortraitReady()
      }
    }
    if (cropped || input || formData.citizenImage) {
      imagesRestoredRef.current = true
    }
    return { cropped, input }
  }, [])

  /** Restore uploads + resume/restart AI gen after Privy or a full page reload. */
  const restoreWizardArtifacts = useCallback((): { cropped?: File; input?: File } => {
    let cropped: File | undefined
    let input: File | undefined

    const sessionCropped = readSerializedImageFromSession(CROPPED_IMAGE_SESSION_KEY)
    if (sessionCropped) {
      cropped = base64ToFile(sessionCropped)
      setCroppedInputImage(cropped)
    }
    const sessionInput = readSerializedImageFromSession(INPUT_IMAGE_SESSION_KEY)
    if (sessionInput) {
      input = base64ToFile(sessionInput)
      setInputImage(input)
    }

    const caches = [restoreAnonymousFormCache(), address ? restoreCache() : null].filter(
      Boolean
    ) as any[]

    for (const entry of caches) {
      const formData = entry?.formData || entry
      const applied = applyCachedFormImages(formData)
      cropped = cropped || applied.cropped
      input = input || applied.input
      if (formData?.citizenData?.name && !citizenDataRef.current.name) {
        setCitizenData(formData.citizenData)
      }
    }

    return { cropped, input }
  }, [address, restoreCache, applyCachedFormImages])

  /**
   * Full reset: clear every persisted artifact (local + session storage) and
   * reset React state so the user genuinely starts from step 1. Restore guards
   * are flipped back on so a subsequent reload won't re-hydrate stale data.
   */
  const handleStartOver = useCallback(() => {
    clearCache()
    clearAnonymousFormCache()
    clearPendingProfileSession()
    clearPendingImageJob()
    clearSessionImageSnapshots()
    clearAiPortraitReady()

    imagesRestoredRef.current = false
    hasRestoredFromSessionRef.current = false
    hasRestoredWizardArtifactsRef.current = false
    hasRestoredInProgressFlowRef.current = false
    hasMigratedAnonCacheRef.current = false
    processingPendingProfileRef.current = false

    setCitizenImage(undefined)
    setSavedAiImage(undefined)
    setInputImage(undefined)
    setCroppedInputImage(undefined)
    setCitizenData({
      name: '',
      email: '',
      description: '',
      location: '',
      view: '',
      discord: '',
      website: '',
      twitter: '',
      formResponseId: '',
    })
    setAgreedToCondition(false)
    setIsImageGenerating(false)
    setHasPendingImageJob(false)
    setImageGenProgress(null)
    setProfileSaveError(null)
    setPrivateChoices(NO_CHOICES)
    setProfileResetKey((prev) => prev + 1)
    setStage(1)
  }, [clearCache, setAgreedToCondition])

  // Form Restoration Handler
  const handleFormRestore = useCallback(
    (restored: any) => {
      if (hasRestoredFormDataRef.current) {
        return
      }

      // Handle both old and new cache formats
      const formData = restored.formData || restored

      const hasProfile = !!formData?.citizenData?.name
      const hasImages =
        !!formData?.croppedInputImage || !!formData?.inputImage || !!formData?.citizenImage

      if (!formData || (!hasProfile && !hasImages)) {
        console.error('[CreateCitizen] Invalid cache structure, nothing to restore')
        return
      }

      hasRestoredFormDataRef.current = true
      cachedFormHasImageRef.current = hasImages

      if (typeof restored.stage === 'number') {
        setStage((current) => Math.max(current, restored.stage))
      } else if (hasProfile) {
        setStage((current) => (current < 2 ? 2 : current))
      }

      if (hasProfile) {
        setCitizenData(formData.citizenData)
      }
      if (formData.privateChoices) setPrivateChoices(formData.privateChoices)

      const croppedInputImageRestored = restoreImageFromCache(
        formData.croppedInputImage,
        setCroppedInputImage,
        'cropped input image'
      )
      const inputImageRestored = restoreImageFromCache(
        formData.inputImage,
        setInputImage,
        'input image'
      )
      const citizenImageRestored = restoreImageFromCache(
        formData.citizenImage,
        setCitizenImage,
        'citizen image'
      )
      // If citizenImage was restored and is a Comfy download (not the crop),
      // it's an AI portrait. SerializedFile stores bytes on `data`, not dataURL.
      if (
        citizenImageRestored &&
        formData.citizenImage &&
        isSerializedFile(formData.citizenImage)
      ) {
        const crop = isSerializedFile(formData.croppedInputImage)
          ? formData.croppedInputImage
          : undefined
        if (restoredCitizenImageLooksLikeAi(formData.citizenImage, crop)) {
          markAiPortraitReady()
        }
      }

      imagesRestoredRef.current =
        citizenImageRestored || inputImageRestored || croppedInputImageRestored

      // Trigger gas estimation after form restore
      setTimeout(() => {
        if (restored.stage === 2 && formData.citizenData?.name) {
          estimateMintGas()
        }
      }, 100)

      const agreedValue = formData.agreedToCondition ?? false
      setAgreedToCondition(agreedValue)

      if (formData.selectedChainSlug) {
        const chain = v4SlugToV5Chain(formData.selectedChainSlug)
        if (chain) {
          setSelectedChain(chain)
        }
      }
    },
    [setSelectedChain, setAgreedToCondition, restoreImageFromCache, estimateMintGas]
  )

  // ===== Side Effects =====

  // ===== Effect Group: Form Restoration =====
  useEffect(() => {
    if (router.isReady && router.query.onrampSuccess !== 'true') {
      hasRestoredFormDataRef.current = false
    }
  }, [router.isReady, router.query.onrampSuccess])

  useEffect(() => {
    if (
      !isClientHydrated ||
      !router.isReady ||
      router.query.onrampSuccess !== 'true' ||
      hasRestoredFormDataRef.current
    ) {
      return
    }

    const jwtAddress = getAddressFromJWT()
    const restored = restoreCache(jwtAddress || undefined)

    if (restored) {
      const formData = restored.formData || restored
      if (formData && formData.citizenData) {
        startTransition(() => handleFormRestore(restored))
      }
    }
  }, [
    isClientHydrated,
    router.isReady,
    router.query.onrampSuccess,
    restoreCache,
    handleFormRestore,
    getAddressFromJWT,
  ])

  // Mint Handler
  const callMint = useCallback(async () => {
    const mintType: MintType = discountQuote ? 'discount' : freeMint ? 'sponsored' : 'paid'
    // Card when this click opens the onramp or the visitor already returned
    // from one. Crypto when the wallet can cover the mint.
    let paymentMethod: PaymentMethod = paidWithCardRef.current ? 'card' : 'crypto'
    const noteMintClick = () =>
      trackSignupStep('mint_clicked', { mint_type: mintType, payment_method: paymentMethod })
    // Validation
    const selectedImage = hasAiPortrait && citizenImage ? citizenImage : croppedInputImage

    if (!address) {
      noteMintClick()
      return toast.error('Please connect your wallet to continue.')
    }

    if (mintComplete) {
      return
    }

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
      return toast.error('Still checking your invite. Please wait a moment.')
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
        return toast.error('Gas estimation is still loading. Please wait a moment and try again.')
      }
    }

    let mintReported = false
    let confirmedTxHash: string | undefined = matchingSavedDiscountPayment?.txHash
    let mintedImageUri = ''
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

      if (isPrivate) {
        // Before the balance check, so nobody buys ETH for a signup we can't store.
        await saveSignup({
          wallet: address,
          statedCountry,
          photo: selectedImage ?? null,
          profile: {
            name: citizenData.name,
            email: citizenData.email,
            bio: citizenData.description ?? '',
            city: citizenData.location ?? '',
            discord: citizenData.discord ?? '',
            twitter: citizenData.twitter ?? '',
            website: citizenData.website ?? '',
            instagram: '',
            linkedin: '',
            ...privateChoices,
          },
        })
      }

      // Refresh live balance before deciding whether the user needs to fund.
      // Never ask for funds when a confirmed discount payment is already on-chain
      // or when the mint is sponsored.
      if (!freeMint && !matchingSavedDiscountPayment) {
        const fresh = await fetchFreshBalance()
        const currentBalanceWei = fresh?.wei ?? nativeBalanceWei ?? BigInt(0)
        const currentWalletChain = fresh?.chain ?? walletChain

        if (discountQuote) {
          if (currentWalletChain && currentWalletChain.id !== DEFAULT_CHAIN_V5.id) {
            setIsLoadingMint(false)
            setCheckoutSubstate(null)
            noteMintClick()
            return toast.error(`Switch to ${DEFAULT_CHAIN_V5.name} to pay this discount.`)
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
          payWei = await walletPaymentForTreasury(DEFAULT_CHAIN_V5, treasuryWei)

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
            errorMessage:
              'Image upload failed while resuming activation. Click resume to try again.',
            submittedAt: Date.now(),
          }
          writeUnresolvedCheckoutPayment(paused)
          setUnresolvedPayment(paused)
          setCheckoutSubstate('recovery_discount_activation')
        } else {
          setCheckoutSubstate(null)
        }
        return toast.error('Image upload to IPFS failed. Please try again.')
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
      const profile = await resolveMintFields()

      trackSignupStep('mint_submitted', { mint_type: mintType, payment_method: paymentMethod })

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
            throw new Error('Please sign in to continue.')
          }
          setCheckoutSubstate('confirming_payment')
          const payment = await sendAndConfirmTransaction({
            transaction: prepareTransaction({
              client,
              chain: DEFAULT_CHAIN_V5,
              to: discountQuote.payTo,
              value: due,
            }),
            account,
          })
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
        mint = await executeCrossChainMint(newImageIpfsHash, payWei, profile, (originTxHash) => {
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
        })
      } else {
        setCheckoutSubstate('confirming_payment')
        mint = await executeDirectMint(newImageIpfsHash, treasuryWei, profile, (txHash) => {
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
        })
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
          chainId: confirmedTxChainId ?? selectedChain.id,
          chainName: confirmedTxChainName ?? selectedChain.name,
          token: isDiscountFlow ? inviteToken ?? matchingSavedDiscountPayment?.token : undefined,
          dueWei: discountQuote?.dueWei ?? matchingSavedDiscountPayment?.dueWei,
          imageUri: mintedImageUri || undefined,
          errorMessage:
            'Your transaction was submitted, but we could not read the Citizen token ID yet. Check your membership status before trying anything else.',
          submittedAt: Date.now(),
        }
        writeUnresolvedCheckoutPayment(unverified)
        setUnresolvedPayment(unverified)
        setActiveTxHash(receiptTxHash)
        setActiveTxChainId(unverified.chainId)
        setCheckoutSubstate(
          isDiscountFlow ? 'recovery_discount_activation' : 'recovery_unverified_tx'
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

      // A TypeError mentioning "buffer" is viem failing to decode an empty RPC
      // response — a transient network issue, not a user-actionable error.
      const isRpcDecodeError = err instanceof TypeError && String(err?.message).includes('buffer')
      const friendlyError = isRpcDecodeError
        ? 'Network hiccup while reading the mint price. Please try again.'
        : err?.message || 'Something went wrong during minting.'

      // If an on-chain payment was already confirmed and NOT refunded, first
      // check whether the Citizen NFT actually landed on-chain (e.g. a network
      // timeout after the server already minted). If it did, complete onboarding
      // immediately instead of stranding the user on an error.
      if (confirmedTxHash && !err?.refunded) {
        const probe = await probeCitizen(DEFAULT_CHAIN_V5, address).catch(() => null)
        if (probe?.status === 'citizen' && probe.tokenId) {
          const fallbackProfile = await resolveMintFields().catch(() => ({
            bio: cleanData(citizenData.description),
            location: '',
            discord: cleanData(citizenData.discord),
            twitter: cleanData(citizenData.twitter),
            website: cleanData(citizenData.website),
            view: citizenData.view || 'public',
          }))
          setIsCitizen(true)
          mintReported = true
          await handlePostMint(
            probe.tokenId,
            fallbackProfile,
            mintedImageUri || '',
            mintedImageFile
          )
          setIsLoadingMint(false)
          return
        }

        const unresolved: UnresolvedCheckoutPayment = {
          kind: isDiscountFlow ? 'discount_activation_failed' : 'tx_submitted_unverified',
          mode: isDiscountFlow ? 'discount' : isCrossChain ? 'cross_chain' : 'direct',
          address,
          txHash: confirmedTxHash,
          chainId: confirmedTxChainId ?? (isDiscountFlow ? DEFAULT_CHAIN_V5.id : selectedChain.id),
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

      toast.error(friendlyError)
      setCheckoutSubstate(null)
      setActiveTxHash(undefined)
      setActiveTxChainId(undefined)
      setIsLoadingMint(false)
    }
  }, [
    trackSignupStep,
    hasAiPortrait,
    citizenImage,
    croppedInputImage,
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
    citizenData,
    isPrivate,
    statedCountry,
    privateChoices,
    resolveMintFields,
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
        const profile = await resolveMintFields().catch(() => ({
          bio: cleanData(citizenData.description),
          location: '',
          discord: cleanData(citizenData.discord),
          twitter: cleanData(citizenData.twitter),
          website: cleanData(citizenData.website),
          view: citizenData.view || 'public',
        }))
        setIsCitizen(true)
        const mintedForAddress = getMintedImageForAddress(address)
        const activeUnresolved =
          unresolvedPayment && unresolvedPayment.address.toLowerCase() === address.toLowerCase()
            ? unresolvedPayment
            : readUnresolvedCheckoutPayment(address)
        const recoveredImageUri = mintedForAddress?.uri || activeUnresolved?.imageUri || ''
        // Use the exact minted IPFS URI when persisted across reloads so a later
        // local/AI image can never replace the portrait written on-chain, and
        // never fall back to raw uncropped `inputImage`.
        const recoveredImageFile =
          mintedForAddress?.file ??
          (recoveredImageUri
            ? null
            : hasAiPortrait && citizenImage
            ? citizenImage
            : croppedInputImage ?? null)
        await handlePostMint(probe.tokenId, profile, recoveredImageUri, recoveredImageFile)
        return
      }

      const fallbackMessage =
        probe.status === 'error'
          ? 'Could not reach the network to check your status. Please try checking again in a moment.'
          : `Membership is not confirmed on ${destinationChain.name} yet. Confirmations can take a few minutes — your payment button remains locked so you are not charged twice.`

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
    citizenData,
    resolveMintFields,
    hasAiPortrait,
    citizenImage,
    croppedInputImage,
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
      const payWei = await walletPaymentForTreasury(DEFAULT_CHAIN_V5, BigInt(String(cost)))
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

  // Native Profile Submission Handler
  const finalizeNativeProfile = useCallback(
    async (profile: { name: string; email: string }) => {
      setProfileSaveError(null)
      setIsSavingProfile(true)
      try {
        if (isPrivate) {
          // Kept in this browser until checkout, then saved to private storage.
          const checked = validateCitizenProfileInput(profile)
          if (!checked.ok) throw new Error(checked.error)
          rememberPrivateSignup()
          clearPendingProfileSession()
          setCitizenData((prev) => ({ ...prev, name: checked.name, email: checked.email }))
          trackCitizenProfileSubmitted({ signed_in: authenticated })
          setStage(2)
          return
        }
        const saved = await submitNativeCitizenProfile(profile)

        // Subscribe to ConvertKit in background — don't block the flow.
        subscribeToNetworkSignup(saved.email).catch((err) => {
          console.warn('ConvertKit signup failed (non-blocking):', err)
        })

        clearPendingProfileSession()
        setCitizenData((prev) => ({
          ...prev,
          name: saved.name,
          email: saved.email,
          formResponseId: saved.contactId,
        }))
        trackCitizenProfileSubmitted({ signed_in: authenticated })
        setStage(2)
      } catch (error: any) {
        console.error('Citizen profile save error:', error)
        trackCitizenProfileError({ error_type: classifyProfileError(error) })
        const message = error?.message || 'Could not save your profile right now. Please try again.'
        setProfileSaveError(message)
        toast.error(message, { duration: 6000 })
      } finally {
        setIsSavingProfile(false)
      }
    },
    [subscribeToNetworkSignup, authenticated, isPrivate]
  )

  const handleExternalLogin = useCallback(
    (draft: CitizenProfileDraft) => {
      writeProfileDraftToSession(draft)
      trackSignupStep('signin_prompt')
      if (draft.email) {
        login({ prefill: { type: 'email', value: draft.email } })
      } else {
        login()
      }
    },
    [login, trackSignupStep]
  )

  // Persist original upload (compressed) so re-cropping survives a Privy navigation.
  // This is the lowest-priority artifact — the resilient session writer will evict
  // it first under quota pressure in favor of the cropped image / pending job.
  useEffect(() => {
    if (!inputImage) return
    serializeForStorage(inputImage)
      .then((serialized) => {
        if (serialized) writeSerializedImageToSession(INPUT_IMAGE_SESSION_KEY, serialized)
      })
      .catch((err) => console.warn('[CreateCitizen] Failed to persist input image:', err))
  }, [inputImage, serializeForStorage])

  // Client-only: restore wizard step, cached images, and in-flight AI jobs after Privy / reload.
  useEffect(() => {
    if (!isClientHydrated || hasRestoredFromSessionRef.current) return
    hasRestoredFromSessionRef.current = true

    const restoredStage = restoreWizardStageFromSession()

    startTransition(() => {
      if (restoredStage > 0) {
        setStage((current) => (current < restoredStage ? restoredStage : current))
      }
    })

    if (!hasRestoredWizardArtifactsRef.current) {
      hasRestoredWizardArtifactsRef.current = true
      const { cropped } = restoreWizardArtifacts()
      const sourceForGen = getGenerationSourceImage(cropped, undefined)

      const pendingJob = readPendingImageJob()
      // Only eagerly clear stale 'uploading' jobs, which have no jobId to
      // recover. A stale 'polling' job still has a real comfy.icu jobId that
      // may already have a completed portrait waiting — decideImageResumeAction
      // below will try to resume it rather than discard it.
      if (pendingJob && isPendingImageJobStale(pendingJob) && pendingJob.status !== 'polling') {
        clearPendingImageJob()
      }

      const freshJob = readPendingImageJob()
      const hasAiPortraitAlready =
        isAiPortraitReady() && hasAiPortraitImage(citizenImageRef.current, cropped)

      const resumeAction = decideImageResumeAction({
        job: freshJob,
        jobStale: freshJob ? isPendingImageJobStale(freshJob) : true,
        hasAiPortraitReady: hasAiPortraitAlready,
        hasSourceImage: !!sourceForGen,
      })

      if (resumeAction === 'resume-polling') {
        void runImageJobPolling(sourceForGen)
      } else if (resumeAction === 'restart-generation' && sourceForGen) {
        clearPendingImageJob()
        void restartImageGeneration(sourceForGen)
      } else if (freshJob && freshJob.status === 'uploading') {
        clearPendingImageJob()
        startTransition(() => setHasPendingImageJob(false))
      }
    }
  }, [isClientHydrated, restoreWizardArtifacts, runImageJobPolling, restartImageGeneration])

  // Copy anonymous localStorage progress to the wallet-scoped key once an address exists.
  const hasMigratedAnonCacheRef = useRef(false)
  useEffect(() => {
    if (!isClientHydrated || !address || hasMigratedAnonCacheRef.current) return
    const anon = restoreAnonymousFormCache()
    if (!anon) return
    const walletCache = restoreCache()
    if (walletCache?.formData?.citizenData?.name) {
      hasMigratedAnonCacheRef.current = true
      return
    }
    const formData = anon.formData || anon
    if (!formData?.citizenData && (anon.stage ?? 0) < 1) return

    hasMigratedAnonCacheRef.current = true
    if (formData?.citizenData) {
      setCache(formData, anon.stage)
    }
    startTransition(() => {
      if (!hasRestoredFormDataRef.current && (anon.stage ?? 0) >= 1) {
        handleFormRestore(anon)
      } else if (!imagesRestoredRef.current) {
        applyCachedFormImages(formData)
      }
    })
  }, [
    isClientHydrated,
    address,
    restoreCache,
    setCache,
    stage,
    handleFormRestore,
    applyCachedFormImages,
  ])

  // After Privy sign-in (inline OTP or Google/Wallet OAuth), finish saving any
  // pending native profile draft and restore in-progress flow when needed.
  useEffect(() => {
    if (!isClientHydrated || !authenticated || processingPendingProfileRef.current) return

    const pendingDraft = readProfileDraftFromSession()
    if (pendingDraft?.pendingSubmit) {
      const resolvedEmail = pendingDraft.email || extractPrivyUserEmail(privyUser)
      const validated = validateCitizenProfileInput({
        name: pendingDraft.name,
        email: resolvedEmail,
      })

      if (validated.ok) {
        // Mark no longer pending before the async call so a transient failure
        // leaves their typed name/email intact without auto-looping.
        writeProfileDraftToSession({
          name: validated.name,
          email: validated.email,
          pendingSubmit: false,
        })
        startTransition(() => {
          if (stage === 0) setStage(1)
        })
        processingPendingProfileRef.current = true
        hasRestoredInProgressFlowRef.current = true
        finalizeNativeProfile({ name: validated.name, email: validated.email }).finally(() => {
          processingPendingProfileRef.current = false
        })
        return
      }

      // User signed in (e.g. with wallet or Google) before completing both fields;
      // keep whatever they typed and let them finish on the Profile step.
      writeProfileDraftToSession({
        name: pendingDraft.name,
        email: resolvedEmail,
        pendingSubmit: false,
      })
      hasRestoredInProgressFlowRef.current = true
      return
    }

    if (hasRestoredInProgressFlowRef.current) return

    startTransition(() => {
      // Profile already completed before a remount — jump straight to checkout.
      if (stage < 2) {
        if (citizenData.name) {
          hasRestoredInProgressFlowRef.current = true
          setStage(2)
          clearPendingProfileSession()
          return
        }
        const walletCache = address ? restoreCache() : null
        const cachedName =
          walletCache?.formData?.citizenData?.name ||
          restoreAnonymousFormCache()?.formData?.citizenData?.name
        if (cachedName) {
          hasRestoredInProgressFlowRef.current = true
          const toRestore = walletCache || restoreAnonymousFormCache()
          if (toRestore) handleFormRestore(toRestore)
          else setStage(2)
          clearPendingProfileSession()
          return
        }
      }

      if (!imagesRestoredRef.current) {
        restoreWizardArtifacts()
      }

      const anon = restoreAnonymousFormCache()
      const formData = anon?.formData || anon
      if (anon && formData && (anon.stage ?? 0) >= 1 && !hasRestoredInProgressFlowRef.current) {
        hasRestoredInProgressFlowRef.current = true
        handleFormRestore(anon)
      }
    })

    // Lock after the first authenticated restore pass. This effect exists to
    // restore in-progress state once (e.g. after a Privy remount wipes React
    // state). Without this lock it re-runs on every `stage` change and would
    // bounce the user back to checkout when they intentionally navigate
    // backward (e.g. "Change photo" on the Review step sets stage 0).
    hasRestoredInProgressFlowRef.current = true
  }, [
    isClientHydrated,
    authenticated,
    privyUser,
    finalizeNativeProfile,
    stage,
    citizenData.name,
    handleFormRestore,
    address,
    restoreCache,
    restoreWizardArtifacts,
  ])

  // Regenerate Handler for Review step
  const handleRegenerateFromReview = useCallback(async () => {
    if (!croppedInputImage) {
      toast.error('No image to regenerate from. Please upload a photo first.')
      return
    }

    clearAiPortraitReady()
    setCitizenImage(undefined)
    setSavedAiImage(undefined)
    setIsImageGenerating(true)
    setHasPendingImageJob(true)

    try {
      await regenerateAIImage(croppedInputImage)
    } catch (error) {
      console.error('Regeneration error:', error)
      toast.error(
        'Image generation is unavailable right now — you can continue with your uploaded photo.'
      )
    } finally {
      // Always release the generating state so the user can keep their cropped
      // photo and proceed to mint even when AI generation fails.
      setIsImageGenerating(false)
      setHasPendingImageJob(false)
    }
  }, [croppedInputImage, regenerateAIImage])

  // ===== Effect Group: Gas Estimation =====
  useEffect(() => {
    if (stage !== 2 || !address) {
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
        const pay = await walletPaymentForTreasury(DEFAULT_CHAIN_V5, treasury)
        if (cancelled) return
        setRenewalPriceWei(pay)
        setStakeIncluded(pay > treasury)
        setIsLoadingRenewalPrice(false)
      })
      .catch((err) => {
        console.error('Failed to fetch citizenship renewal price:', err)
        if (!cancelled) {
          setRenewalPriceWei(null)
          setStakeIncluded(false)
          setIsLoadingRenewalPrice(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [stage, address, citizenContract, selectedChain])

  useEffect(() => {
    if (stage === 2 && address && citizenData.name) {
      estimateMintGas()
    }
  }, [stage, address, citizenData.name, selectedChainSlug, estimateMintGas])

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

  const onrampChain = discountQuote ? DEFAULT_CHAIN_V5 : selectedChain
  const onrampChainSlug = discountQuote ? defaultChainSlug : selectedChainSlug

  useOnrampAutoTransaction({
    address,
    context: 'citizen',
    expectedChainSlug: onrampChainSlug,
    refetchNativeBalance,
    onTransaction: callMint,
    onFormRestore: handleFormRestore,
    checkBalanceSufficient,
    shouldProceed: (restored) => {
      const formData = restored.formData || restored
      const hasImage = formData.citizenImage || formData.inputImage || formData.croppedInputImage
      const isImageValid =
        hasImage &&
        ((formData.citizenImage && isSerializedFile(formData.citizenImage)) ||
          (formData.inputImage && isSerializedFile(formData.inputImage)) ||
          (formData.croppedInputImage && isSerializedFile(formData.croppedInputImage)) ||
          (formData.citizenImage && formData.citizenImage !== 'PENDING_SERIALIZATION') ||
          (formData.inputImage && formData.inputImage !== 'PENDING_SERIALIZATION') ||
          (formData.croppedInputImage && formData.croppedInputImage !== 'PENDING_SERIALIZATION'))
      return formData.agreedToCondition && (!hasImage || isImageValid)
    },
    restoreCache: getCachedForm,
    getChainSlugFromCache: (restored) => restored?.formData?.selectedChainSlug,
    setStage,
    setSelectedWallet,
    waitForReady: () => {
      if (invitePending) return false
      const gasEstimateReady =
        Boolean(freeMint || discountQuote) || (!isLoadingGasEstimate && estimatedGas > BigInt(0))
      const gasPriceReady =
        Boolean(freeMint) || (effectiveGasPrice !== undefined && effectiveGasPrice > BigInt(0))
      const imagesReady =
        !cachedFormHasImageRef.current ||
        imagesRestoredRef.current ||
        !!citizenImage ||
        !!inputImage ||
        !!croppedInputImage
      return gasEstimateReady && gasPriceReady && imagesReady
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
          : storedUnresolved.kind === 'discount_activation_failed'
          ? 'recovery_discount_activation'
          : 'recovery_unverified_tx'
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
        : effectiveUnresolvedPayment?.kind === 'discount_activation_failed'
        ? 'recovery_discount_activation'
        : effectiveUnresolvedPayment?.kind === 'tx_submitted_unverified'
        ? 'recovery_unverified_tx'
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
    })
  }, [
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

  // ===== Effect Group: UI State Sync =====
  useEffect(() => {
    if (isImageGenerating && hasAiPortrait) {
      setIsImageGenerating(false)
      setHasPendingImageJob(false)
      setImageGenProgress(null)
    }
  }, [citizenImage, croppedInputImage, isImageGenerating, hasAiPortrait])

  // Sync regeneration loading — only clear when regeneration ends (not while
  // initial background generation is running with isRegenerating false).
  useEffect(() => {
    if (isRegenerating) {
      setIsImageGenerating(true)
      wasRegeneratingRef.current = true
    } else if (wasRegeneratingRef.current) {
      wasRegeneratingRef.current = false
      setIsImageGenerating(false)
    }
  }, [isRegenerating])

  useEffect(() => {
    if (!isRegenerating) {
      setRegenElapsedMs(0)
      return
    }
    const start = Date.now()
    const timer = setInterval(() => setRegenElapsedMs(Date.now() - start), 250)
    return () => clearInterval(timer)
  }, [isRegenerating])

  useEffect(() => {
    if (stage > lastStage) {
      setLastStage(stage)
    }
  }, [stage, lastStage])

  // Sync refs with state for callback access
  useEffect(() => {
    agreedToConditionRef.current = agreedToCondition
    citizenDataRef.current = citizenData
    citizenImageRef.current = citizenImage
    inputImageRef.current = inputImage
    croppedInputImageRef.current = croppedInputImage
    stageRef.current = stage
    selectedChainSlugRef.current = onrampChainSlug
    imagesRestoredRef.current = !!citizenImage || !!inputImage || !!croppedInputImage
  }, [
    agreedToCondition,
    citizenData,
    citizenImage,
    inputImage,
    croppedInputImage,
    stage,
    onrampChainSlug,
  ])

  // ===== Effect Group: Caching =====
  useEffect(() => {
    if (stage === 2 && agreedToCondition && address) {
      const performCache = async () => {
        const cacheData = await serializeCacheData()
        setCache({ ...cacheData, agreedToCondition: true }, stage)
      }
      performCache()
    }
  }, [agreedToCondition, stage, address, serializeCacheData, setCache])

  // beforeunload backup: emergency state saving before page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (stage === 2 && agreedToConditionRef.current && address) {
        // Use synchronous localStorage directly since beforeunload timing is critical
        // Check existing cache to avoid overwriting properly serialized images
        const cacheKey = `CreateCitizenCacheV1_${address.toLowerCase()}`
        let existingCache: any = null
        try {
          const existing = localStorage.getItem(cacheKey)
          if (existing) {
            existingCache = JSON.parse(existing)
          }
        } catch (e) {
          // Ignore parse errors
        }

        // Only use PENDING_SERIALIZATION if we don't have properly serialized images
        const existingFormData = existingCache?.formData || existingCache
        const hasSerializedCitizenImage =
          existingFormData?.citizenImage && isSerializedFile(existingFormData.citizenImage)
        const hasSerializedInputImage =
          existingFormData?.inputImage && isSerializedFile(existingFormData.inputImage)
        const hasSerializedCroppedInputImage =
          existingFormData?.croppedInputImage &&
          isSerializedFile(existingFormData.croppedInputImage)

        const cacheData = {
          stage: stageRef.current,
          formData: {
            citizenData: citizenDataRef.current,
            citizenImage: hasSerializedCitizenImage
              ? existingFormData.citizenImage
              : citizenImageRef.current
              ? 'PENDING_SERIALIZATION'
              : null,
            inputImage: hasSerializedInputImage
              ? existingFormData.inputImage
              : inputImageRef.current
              ? 'PENDING_SERIALIZATION'
              : null,
            croppedInputImage: hasSerializedCroppedInputImage
              ? existingFormData.croppedInputImage
              : croppedInputImageRef.current
              ? 'PENDING_SERIALIZATION'
              : null,
            agreedToCondition: agreedToConditionRef.current,
            selectedChainSlug: selectedChainSlugRef.current,
          },
          timestamp: Date.now(),
        }
        try {
          localStorage.setItem(cacheKey, JSON.stringify(cacheData))
        } catch (e) {
          console.error('[CreateCitizen] beforeunload cache save failed:', e)
        }
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [stage, address])

  // Cache form state continuously (removed onrampModalOpen guard for more aggressive caching).
  // Do not require a wallet address — signed-out users use the anonymous cache key
  // until they authenticate at profile submit. Only write once the user has actual
  // progress (profile or photo) so initial mount at stage 1 does not overwrite a
  // restored cache or recreate an expired cache that was just cleared.
  useEffect(() => {
    if (
      stage >= 0 &&
      !mintComplete &&
      (citizenData.name || citizenImage || inputImage || croppedInputImage)
    ) {
      const performCache = async () => {
        const cacheData = await serializeCacheData()
        setCache(cacheData, stage)
      }
      performCache()
    }
  }, [
    stage,
    address,
    serializeCacheData,
    setCache,
    citizenData.name,
    citizenImage,
    inputImage,
    croppedInputImage,
    agreedToCondition,
    selectedChainSlug,
    mintComplete,
  ])

  // Navigate to the citizen dashboard (context is already seeded, so it renders
  // immediately instead of bouncing to the marketing homepage).
  const goToDashboard = useCallback(() => {
    router.push('/dashboard?tour=1')
  }, [router])

  // Copy the new citizen's referral link so they can invite someone right from
  // the welcome screen.
  const handleWelcomePortraitSaved = useCallback(
    (savedFile: File, ipfsUri: string) => {
      setMintedImageFile(savedFile)
      setMintedImageUri(ipfsUri)
      setCitizenImage(savedFile)
      if (mintedCitizen) {
        const updatedCitizen = {
          ...mintedCitizen,
          metadata: {
            ...mintedCitizen.metadata,
            image: ipfsUri,
          },
        }
        setMintedCitizen(updatedCitizen)
        seedCitizen(updatedCitizen)
      }
    },
    [mintedCitizen, seedCitizen]
  )

  // Memoize the welcome image object URL so the overlay doesn't allocate a new
  // one on every render, and revoke it when the source changes / on unmount.
  const reviewPreviewFile = useMemo(
    () =>
      getReviewPreviewFile({
        citizenImage,
        croppedInputImage,
        inputImage,
        isImageGenerating,
        hasPendingImageJob,
        aiPortraitReady: isAiPortraitReady() || isGeneratedAiPortraitFile(citizenImage),
      }),
    [citizenImage, croppedInputImage, inputImage, isImageGenerating, hasPendingImageJob]
  )
  const reviewPreviewUrl = useMemo(
    () => (reviewPreviewFile ? URL.createObjectURL(reviewPreviewFile) : null),
    [reviewPreviewFile]
  )
  useEffect(() => {
    return () => {
      if (reviewPreviewUrl) URL.revokeObjectURL(reviewPreviewUrl)
    }
  }, [reviewPreviewUrl])

  const mintedObjectUrl = useMemo(
    () => (mintedImageFile ? URL.createObjectURL(mintedImageFile) : null),
    [mintedImageFile]
  )
  useEffect(() => {
    return () => {
      if (mintedObjectUrl) URL.revokeObjectURL(mintedObjectUrl)
    }
  }, [mintedObjectUrl])

  const welcomeImageUrl = useMemo(() => {
    if (mintedObjectUrl) return mintedObjectUrl
    if (!mintedImageUri) return null
    if (mintedImageUri.startsWith('ipfs://')) {
      return `${IPFS_GATEWAY}${mintedImageUri.slice('ipfs://'.length)}`
    }
    return mintedImageUri
  }, [mintedObjectUrl, mintedImageUri])

  // ===== Effect Group: Data Fetching =====
  useEffect(() => {
    if (!address) return
    let cancelled = false
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), INVITE_CHECK_TIMEOUT_MS)

    // Leave the invite pending (never a full-price mint) but surface a retry.
    const failInviteCheck = (message: string) => {
      if (cancelled) return
      setInviteCheckError(message)
      toast.error(message)
    }

    const getTotalPaid = async () => {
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
              ? 'Checking your invite is taking too long. Please try again.'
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
          toast.error(
            serverMessage || 'This invite link is invalid, expired, or has already been used.'
          )
        } else if (!inviteToken) {
          setFreeMint(false)
          setDiscountQuote(null)
        }
      } else {
        let data: any
        try {
          ;({ data } = await res.json())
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
    getTotalPaid().finally(() => clearTimeout(timeout))
    return () => {
      cancelled = true
      clearTimeout(timeout)
      controller.abort()
    }
  }, [address, inviteToken, inviteCheckNonce, isPrivate])

  // ===== JSX Render =====
  return (
    <Container>
      <ContentLayout
        isProfile
        mode="compact"
        header="Become a Citizen"
        mainPadding
        headerSize="max(20px, 3vw)"
        preFooter={
          <>
            <ExpandedFooter
              callToActionImage="/assets/MoonDAO-Logo-White.svg"
              callToActionTitle="Join the Network"
              callToActionButtonText="Learn More"
              callToActionButtonLink="/join"
              hasCallToAction={true}
              darkBackground={true}
              isFullwidth={false}
            />
          </>
        }
        description=""
      >
        <div className="w-full">
          {/* Header bar with steps + close */}
          <div className="flex items-center justify-between mb-6">
            <Steps
              className="w-full max-w-[320px]"
              steps={['Profile', 'Checkout']}
              currStep={stage === 0 ? 1 : stage - 1}
              lastStep={Math.max(0, lastStage - 1)}
              setStep={(value) => {
                const next = typeof value === 'function' ? value(stage - 1) : value
                setStage(next + 1)
              }}
            />
            <div className="ml-4 flex items-center gap-2 flex-shrink-0">
              {(stage !== 1 ||
                !!inputImage ||
                !!croppedInputImage ||
                !!citizenImage ||
                !!citizenData.name) && (
                <button
                  onClick={handleStartOver}
                  className="text-xs text-slate-500 hover:text-slate-300 transition-colors underline underline-offset-2"
                  aria-label="Start over"
                >
                  Start over
                </button>
              )}
              <button
                onClick={() => setSelectedTier(null)}
                className="p-2 rounded-xl hover:bg-white/5 transition-colors"
                aria-label="Close"
              >
                <XMarkIcon width={28} height={28} className="text-slate-400" />
              </button>
            </div>
          </div>

          {/* Apple Pay and Google Pay often fail inside Instagram's and other
              apps' built-in browsers, so ask those visitors to switch first. */}
          <InAppBrowserNotice
            onDetected={(info) => trackCitizenInAppBrowser(info)}
            onAction={(action, info) => trackCitizenInAppAction({ action, ...info })}
          />

          {/* Card container */}
          <div className="bg-gradient-to-b from-slate-800/40 to-slate-900/60 backdrop-blur-md border border-white/[0.08] rounded-2xl p-5 sm:p-8">
            {/* Design / Image — stay mounted (hidden) while background AI runs */}
            {keepImageGeneratorMounted && (
              <div
                className={
                  stage === 0
                    ? 'animate-fadeIn'
                    : 'sr-only fixed w-0 h-0 overflow-hidden opacity-0 pointer-events-none'
                }
                aria-hidden={stage !== 0}
              >
                {stage === 0 && (
                  <div className="mb-6">
                    <h2 className="text-2xl font-heading font-semibold text-white mb-2">
                      Your Photo <span className="text-slate-500 text-base">(optional)</span>
                    </h2>
                    <p className="text-slate-400 text-sm leading-relaxed">
                      {isPrivate
                        ? 'Upload a photo of yourself or an avatar and position the crop, or skip this and use the default image. You can change or remove your photo anytime.'
                        : 'Upload a photo of yourself or an avatar and position the crop. You can also turn it into an AI passport portrait, or skip this and use the default image. You can change your photo anytime from your profile.'}
                    </p>
                  </div>
                )}
                <ImageGenerator
                  image={citizenImage}
                  setImage={setCitizenImage}
                  inputImage={inputImage}
                  setInputImage={setInputImage}
                  // If the profile is already done (e.g. user hit "Change
                  // photo" on Review), return straight to checkout instead of
                  // making them redo the Profile step.
                  nextStage={() => setStage(citizenData.name ? 2 : 1)}
                  stage={stage}
                  generateInBG
                  onGenerationStateChange={setIsImageGenerating}
                  onGenerationProgress={handleImageGenProgress}
                  onCrop={handleCrop}
                  hadExistingProfile={Boolean(citizenData.name)}
                  photoOnly={isPrivate}
                />
                {stage === 0 && !inputImage && (
                  <button
                    onClick={() => setStage(citizenData.name ? 2 : 1)}
                    className="mt-4 w-full text-sm text-slate-400 hover:text-white transition-colors"
                  >
                    {citizenImage || croppedInputImage
                      ? '← Back to checkout'
                      : 'Skip — use the default image'}
                  </button>
                )}
              </div>
            )}

            {/* Stage 1: Native Profile & Sign-in */}
            {stage === 1 && (
              <div className="animate-fadeIn">
                {process.env.NEXT_PUBLIC_ENV === 'dev' && (
                  <button
                    className="mb-3 text-xs text-slate-500 hover:text-slate-300 transition-colors"
                    onClick={() => {
                      setCitizenData({
                        name: 'Test',
                        description: 'Testing',
                        email: 'test@test.com',
                        discord: '',
                        website: 'https://moondao.com',
                        twitter: '',
                        location: 'Earth',
                        view: 'public',
                        formResponseId: '0000',
                      })
                      setStage(2)
                    }}
                  >
                    Use Testing Data
                  </button>
                )}
                {inviterWallet && <InvitedBy wallet={inviterWallet} />}
                <CitizenProfileStep
                  key={profileResetKey}
                  initialName={citizenData.name}
                  initialEmail={citizenData.email}
                  authenticated={authenticated}
                  isGuest={isGuest}
                  privyUser={privyUser}
                  isSavingProfile={isSavingProfile}
                  saveError={profileSaveError}
                  priceEth={priceEth}
                  priceUsd={priceUsd}
                  hasInvite={Boolean(inviteToken) || Boolean(freeMintProp) || freeMint}
                  isReferral={inviterWallet !== null}
                  isPrivate={isPrivate}
                  onClearSaveError={() => setProfileSaveError(null)}
                  onCompleteAuthenticated={finalizeNativeProfile}
                  onOpenExternalLogin={handleExternalLogin}
                  onSignInPrompted={() => trackSignupStep('signin_prompt')}
                />
              </div>
            )}

            {/* Stage 2: Review & Mint */}
            {stage === 2 && (
              <div className="animate-fadeIn flex flex-col gap-8">
                <div>
                  <h2 className="text-2xl font-heading font-semibold text-white mb-2">
                    Review & Mint
                  </h2>
                  <p className="text-slate-400 text-sm">
                    Review your profile before finalizing your registration.
                  </p>
                </div>

                {/* Image preview */}
                <div className="flex flex-col items-center gap-4">
                  <div className="relative w-full max-w-[400px] aspect-square rounded-2xl border border-white/[0.08] bg-slate-900/60 overflow-hidden">
                    {(reviewPreviewUrl || !isAwaitingAiPortrait) && (
                      <Image
                        src={reviewPreviewUrl ?? DEFAULT_CITIZEN_IMAGE_PATH}
                        alt="citizen-image"
                        fill
                        style={{ objectFit: 'cover' }}
                        className={`rounded-2xl transition-opacity duration-300 ${
                          isAwaitingAiPortrait && !hasAiPortrait
                            ? 'opacity-30 blur-[2px]'
                            : 'opacity-100'
                        }`}
                      />
                    )}
                    {isAwaitingAiPortrait && !hasAiPortrait && (
                      <CitizenImageGenerationProgress
                        phase={activeImageGenProgress?.phase ?? 'uploading'}
                        elapsedMs={activeImageGenProgress?.elapsedMs ?? 0}
                        progressPct={
                          activeImageGenProgress?.progressPct ?? computeProgressPct('uploading', 0)
                        }
                        isBackgroundFlow
                        tipIndex={activeImageGenProgress?.tipIndex ?? 0}
                        variant="overlay"
                      />
                    )}
                  </div>
                  {!hasAiPortrait && !croppedInputImage && !isAwaitingAiPortrait && (
                    <div className="flex flex-col items-center gap-1.5 max-w-[400px]">
                      <p className="text-slate-400 text-xs text-center leading-relaxed">
                        {isPrivate
                          ? "You'll start with the default Citizen badge. You can add a photo on your welcome screen after becoming a Citizen."
                          : "You'll start with the default Citizen badge so checkout is instant. Upload a photo or create your AI astronaut portrait right on your welcome screen after becoming a Citizen."}
                      </p>
                    </div>
                  )}
                  {(hasAiPortrait || croppedInputImage) && (
                    <div className="flex flex-col items-center gap-3 w-full max-w-[400px]">
                      {!isPrivate && (
                        <div className="flex flex-col sm:flex-row gap-3 w-full">
                          <button
                            onClick={handleRegenerateFromReview}
                            disabled={isImageGenerating || !croppedInputImage}
                            className="flex-1 py-2.5 px-5 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] hover:border-white/[0.2] transition-all duration-200 rounded-2xl font-semibold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                              />
                            </svg>
                            {hasAiPortrait ? 'Regenerate' : 'Make AI portrait (optional)'}
                          </button>
                          {croppedInputImage && hasAiPortrait && (
                            <button
                              onClick={() => {
                                // Preserve the AI portrait so the user can
                                // restore it without regenerating.
                                setSavedAiImage(citizenImage)
                                clearAiPortraitReady()
                                setCitizenImage(croppedInputImage)
                                setIsImageGenerating(false)
                                setHasPendingImageJob(false)
                                clearPendingImageJob()
                                setImageGenProgress(null)
                              }}
                              className="flex-1 py-2.5 px-5 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] hover:border-white/[0.2] transition-all duration-200 rounded-2xl font-semibold text-white text-sm"
                            >
                              Use my photo instead
                            </button>
                          )}
                          {savedAiImage && !hasAiPortrait && (
                            <button
                              onClick={() => {
                                setCitizenImage(savedAiImage)
                                markAiPortraitReady()
                                setSavedAiImage(undefined)
                              }}
                              className="flex-1 py-2.5 px-5 bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] hover:border-white/[0.2] transition-all duration-200 rounded-2xl font-semibold text-white text-sm"
                            >
                              Use AI photo
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        onClick={() => {
                          setCitizenImage(undefined)
                          setSavedAiImage(undefined)
                          setInputImage(undefined)
                          setCroppedInputImage(undefined)
                          setStage(0)
                        }}
                        className="text-xs text-slate-500 hover:text-slate-300 transition-colors underline underline-offset-2"
                      >
                        Change photo
                      </button>
                    </div>
                  )}
                </div>

                {/* Data overview — confirmed required fields only */}
                <DataOverview
                  data={citizenData}
                  title="Confirmed Details"
                  excludeKeys={[
                    'newsletterSub',
                    'formResponseId',
                    'description',
                    'location',
                    'discord',
                    'twitter',
                    'website',
                    'view',
                  ]}
                />

                {/* Optional profile details — editable while image generates */}
                <details className="group bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                  <summary className="flex items-center justify-between gap-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <div>
                      <h3 className="font-heading font-semibold text-base text-white">
                        Additional Details
                      </h3>
                      <p className="text-slate-500 text-xs mt-1">
                        {isAwaitingAiPortrait && !hasAiPortrait
                          ? 'Fill this in while your portrait generates — all fields are optional.'
                          : 'Optional — can be updated anytime from your profile.'}
                      </p>
                    </div>
                    <svg
                      className="w-5 h-5 flex-shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </summary>

                  <div className="flex flex-col gap-4 mt-4">
                    {/* Bio */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                        Bio
                      </label>
                      <textarea
                        value={citizenData.description ?? ''}
                        onChange={(e) =>
                          setCitizenData((prev) => ({ ...prev, description: e.target.value }))
                        }
                        placeholder="Tell the MoonDAO community a bit about yourself…"
                        maxLength={200}
                        rows={3}
                        className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors resize-none"
                      />
                      <p className="text-xs text-slate-600 text-right">
                        {(citizenData.description ?? '').length}/200
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Location */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                          Location
                        </label>
                        <input
                          type="text"
                          value={citizenData.location ?? ''}
                          onChange={(e) =>
                            setCitizenData((prev) => ({ ...prev, location: e.target.value }))
                          }
                          placeholder="City, Country"
                          className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors"
                        />
                      </div>

                      {/* Discord */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                          Discord
                        </label>
                        <input
                          type="text"
                          value={citizenData.discord ?? ''}
                          onChange={(e) =>
                            setCitizenData((prev) => ({ ...prev, discord: e.target.value }))
                          }
                          placeholder="username"
                          className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors"
                        />
                      </div>

                      {/* X / Twitter */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                          X / Twitter
                        </label>
                        <input
                          type="text"
                          value={citizenData.twitter ?? ''}
                          onChange={(e) =>
                            setCitizenData((prev) => ({ ...prev, twitter: e.target.value }))
                          }
                          placeholder="@handle"
                          className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors"
                        />
                      </div>

                      {/* Website */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                          Website
                        </label>
                        <input
                          type="url"
                          value={citizenData.website ?? ''}
                          onChange={(e) =>
                            setCitizenData((prev) => ({ ...prev, website: e.target.value }))
                          }
                          placeholder="https://…"
                          className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                </details>

                {isPrivate && (
                  <PrivateSignupChoices
                    isPublic={privateChoices.isPublic}
                    onPublicChange={(isPublic) =>
                      setPrivateChoices((prev) => ({ ...prev, isPublic }))
                    }
                    newsletter={privateChoices.newsletter}
                    onNewsletterChange={(newsletter) =>
                      setPrivateChoices((prev) => ({ ...prev, newsletter }))
                    }
                  />
                )}
                {isPrivate && (inviteUnavailable || freeMintUnavailable) && (
                  <p
                    id="free-signup-unavailable"
                    role="status"
                    className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200"
                  >
                    {inviteUnavailable
                      ? 'Invite links aren’t available in your region yet. If you continue, you pay the regular price.'
                      : 'Your wallet qualifies for free citizenship, but that isn’t available in your region yet. If you continue, you pay the regular price.'}
                  </p>
                )}

                {/* Cost breakdown */}
                <div className="bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                  <h3 className="font-heading font-semibold text-base mb-3 text-white">
                    Mint cost
                  </h3>
                  {isLoadingMintCosts ? (
                    <p className="text-slate-400 text-sm">Calculating costs…</p>
                  ) : (
                    <dl className="space-y-3 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">
                          {stakeIncluded
                            ? '1-year citizenship, including MOONEY'
                            : '1-year citizenship'}
                        </dt>
                        <dd className="text-right tabular-nums">
                          {discountQuote ? (
                            <span>
                              <span className="block text-slate-500 line-through">
                                {formatEthAmount(discountFullEth)} ETH
                              </span>
                              <span className="text-emerald-400 font-medium">
                                {formatEthAmount(discountDueEth)} ETH
                              </span>
                              <span className="block text-emerald-400/80 text-xs mt-0.5">
                                {discountQuote.discountBps / 10}% off
                              </span>
                            </span>
                          ) : freeMint ? (
                            <span className="text-emerald-400 font-medium">Sponsored</span>
                          ) : (
                            <>
                              <span className="text-white">
                                {formatEthAmount(mintCostBreakdown.renewalEth)} ETH
                              </span>
                              {renewalUsd > 0 && (
                                <span className="block text-slate-400 text-xs mt-0.5">
                                  ~${Math.round(renewalUsd)} / year
                                </span>
                              )}
                            </>
                          )}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-400">Network fee (est.)</dt>
                        <dd className="text-right tabular-nums">
                          {discountQuote ? (
                            <span className="text-white">
                              {effectiveGasPrice && effectiveGasPrice > BigInt(0)
                                ? `${formatEthAmount(
                                    Number(effectiveGasPrice * BigInt(21000)) / 1e18
                                  )} ETH`
                                : 'Paid at checkout'}
                            </span>
                          ) : freeMint ? (
                            <span className="text-emerald-400 font-medium">Sponsored</span>
                          ) : (
                            <span className="text-white">
                              {formatEthAmount(mintCostBreakdown.gasEth)} {nativeSymbol}
                            </span>
                          )}
                        </dd>
                      </div>
                      {!freeMint &&
                        !discountQuote &&
                        isCrossChain &&
                        mintCostBreakdown.bridgeEth > 0 && (
                          <div className="flex justify-between gap-4">
                            <dt className="text-slate-400">Cross-chain bridge (est.)</dt>
                            <dd className="text-white text-right tabular-nums">
                              {formatEthAmount(mintCostBreakdown.bridgeEth)} {nativeSymbol}
                            </dd>
                          </div>
                        )}
                      <div className="flex justify-between gap-4 pt-3 border-t border-white/[0.08]">
                        <dt className="text-slate-300 font-medium">Total due at mint</dt>
                        <dd className="text-white font-medium text-right tabular-nums">
                          {discountQuote ? (
                            <span className="text-emerald-400">
                              {formatEthAmount(discountDueEth)} ETH
                            </span>
                          ) : freeMint ? (
                            <span className="text-emerald-400">Free</span>
                          ) : (
                            <>
                              {formatEthAmount(mintCostBreakdown.totalEth)} {nativeSymbol}
                              {totalMintUsd > 0 && (
                                <span className="block text-slate-400 text-xs font-normal mt-0.5">
                                  ~${Math.round(totalMintUsd)} today
                                </span>
                              )}
                            </>
                          )}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <p className="mt-4 text-slate-500 text-xs leading-relaxed">
                    {discountQuote
                      ? `Your invite takes ${
                          discountQuote.discountBps / 10
                        }% off the first year. You pay ${formatEthAmount(discountDueEth)} ETH on ${
                          DEFAULT_CHAIN_V5.name
                        }, plus a small network fee. Renewal next year is full price${
                          checkoutLive ? ' (0.036 ETH)' : ''
                        }.${
                          checkoutLive
                            ? ' A quarter of the ETH you pay buys MOONEY. Claim the voting power from your dashboard.'
                            : ''
                        }`
                      : freeMint && trialInvite
                      ? `Your invite is a free ${
                          trialInvite.days
                        }-day citizenship trial. You approve MoonDAO once before minting so it can set the trial length. After the trial, renewal is full price${
                          checkoutLive ? ' (0.036 ETH a year)' : ''
                        }.`
                      : freeMint
                      ? `Your citizenship and network fees are fully sponsored — you pay nothing to mint.${
                          checkoutLive ? ' A free invite does not buy MOONEY.' : ''
                        } Renewal is ~1 year from mint.`
                      : checkoutLive
                      ? `Citizenship is 0.036 ETH for one year, paid in ${nativeSymbol} on ${
                          selectedChain?.name ?? 'your network'
                        }. Three quarters is the membership. One quarter buys MOONEY in this payment. Claim the voting power from your dashboard. Gas varies with network conditions. Renewal is ~1 year from mint.`
                      : `Citizenship is paid in ${nativeSymbol} on ${
                          selectedChain?.name ?? 'your network'
                        }. Gas varies with network conditions. Renewal is ~1 year from mint.`}
                  </p>
                </div>

                {/* Info box */}
                <div className="bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                  <h3 className="font-heading font-semibold text-base mb-3 text-white">
                    Citizenship
                  </h3>
                  <p className="text-slate-400 text-sm leading-relaxed">
                    Citizenship lasts for one year and can be renewed at any time.
                    {checkoutLive
                      ? ' A year is 0.036 ETH. Three quarters pays for the membership. One quarter buys MOONEY in this payment.'
                      : ''}
                    {stakeIncluded
                      ? ' If you already have a lock, it is added then. Otherwise claim the voting power from your dashboard.'
                      : ''}{' '}
                    Wallet funds are self-custodied and not dependent on registration.
                  </p>
                  <p className="mt-4 text-slate-500 text-xs text-center">
                    Welcome to the future of off-world coordination with MoonDAO.
                  </p>
                </div>

                {/* Terms + Network + Mint (hidden whenever a payment is in flight, unresolved, or already minted) */}
                {!repaymentBlocked && (
                  <>
                    <TermsCheckbox
                      checked={agreedToCondition}
                      onChange={(newValue) => {
                        setAgreedToCondition(newValue)
                        if (newValue) trackSignupStep('terms_accepted')
                      }}
                    />
                    <NetworkSelector chains={chains} />
                    {isPrivate && <PrivateSignupNotice />}
                    <PrivyWeb3Button
                      id="citizen-checkout-button"
                      skipNetworkCheck={!discountQuote}
                      requiredChain={discountQuote ? DEFAULT_CHAIN_V5 : undefined}
                      loadingLabel={
                        discountQuote
                          ? 'Paying and creating your citizen...'
                          : 'Creating Citizen...'
                      }
                      signInLabel={inviteToken ? 'Sign In to Redeem Invite' : undefined}
                      label={
                        invitePending && inviteCheckError
                          ? 'Retry Invite Check'
                          : invitePending && !address
                          ? 'Connecting wallet...'
                          : invitePending
                          ? 'Checking invite...'
                          : isLoadingMint
                          ? 'Creating Citizen...'
                          : !discountQuote && isLoadingGasEstimate
                          ? 'Estimating Gas...'
                          : discountQuote
                          ? `Pay ${formatEthAmount(discountDueEth)} ETH`
                          : 'Become a Citizen'
                      }
                      className="w-full py-3 gradient-2 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 rounded-2xl font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                      actionDisabled={
                        invitePending && inviteCheckError
                          ? false
                          : !agreedToCondition ||
                            isLoadingMint ||
                            invitePending ||
                            (!discountQuote && isLoadingGasEstimate)
                      }
                      action={invitePending && inviteCheckError ? retryInviteCheck : callMint}
                    />
                  </>
                )}
                {checkoutProgressView && (
                  <CitizenCheckoutProgress
                    view={checkoutProgressView}
                    isBusy={
                      isLoadingMint ||
                      isCheckingMembershipStatus ||
                      (invitePending && !inviteCheckError)
                    }
                    onResumeActivation={
                      effectiveUnresolvedPayment?.kind === 'discount_activation_failed' &&
                      effectiveUnresolvedPayment.txHash
                        ? callMint
                        : undefined
                    }
                    onCheckStatus={handleCheckMembershipStatus}
                    onRetryInviteCheck={
                      invitePending && inviteCheckError ? retryInviteCheck : undefined
                    }
                  />
                )}
              </div>
            )}
          </div>

          {priceDisclosure && <div className="mt-5">{priceDisclosure}</div>}

          {/* Dev Buttons */}
          {process.env.NEXT_PUBLIC_ENV === 'dev' && (
            <div className="flex justify-center gap-4 mt-4">
              <button
                id="citizen-back-button"
                className="text-xs text-slate-500 hover:text-white transition-colors"
                onClick={() => setStage(stage - 1)}
              >
                ← BACK
              </button>
              <button
                id="citizen-next-button"
                className="text-xs text-slate-500 hover:text-white transition-colors"
                onClick={() => setStage(stage + 1)}
              >
                NEXT →
              </button>
            </div>
          )}
        </div>
      </ContentLayout>
      {address && (
        <FundOnrampModal
          enabled={onrampModalOpen}
          setEnabled={setOnrampModalOpen}
          address={address}
          selectedChain={onrampChain}
          ethAmount={requiredEthAmount}
          isWaitingForGasEstimate={isLoadingGasEstimate}
          context="citizen"
          agreed={agreedToCondition}
          selectedWallet={selectedWallet}
          onExit={() => {
            setIsLoadingMint(false)
          }}
          onBeforeNavigate={async () => {
            const currentStage = stageRef.current
            const cacheData = await serializeCacheData()
            setCache({ ...cacheData, selectedChainSlug: onrampChainSlug }, currentStage)
          }}
          onMoonPayBeforeOpen={async () => {
            const currentStage = stageRef.current
            const cacheData = await serializeCacheData()
            setCache({ ...cacheData, selectedChainSlug: onrampChainSlug }, currentStage)
          }}
          checkBalanceSufficient={checkBalanceSufficient}
          refetchBalance={async () => {
            await refetchNativeBalance()
          }}
          onBalanceSufficient={() => {
            setOnrampModalOpen(false)
            callMint()
          }}
          onProviderChange={handleOnrampProvider}
        />
      )}

      {/* Post-mint celebration & welcome portrait studio */}
      {mintComplete && (
        <CitizenWelcomePortraitModal
          citizenName={citizenData.name}
          mintedTokenId={mintedTokenId}
          address={address}
          selectedChain={DEFAULT_CHAIN_V5}
          initialImageUrl={welcomeImageUrl}
          stakeToClaim={stakeToClaim}
          onGoToDashboard={goToDashboard}
          onPortraitSaved={handleWelcomePortraitSaved}
          isPrivate={isPrivate}
        />
      )}
    </Container>
  )
}
