import {
  DEFAULT_CHAIN_V5,
  DEFAULT_TEAM_MULTISIG_SIGNERS,
  TEAM_ADDRESSES,
  TEAM_CREATOR_ADDRESSES,
} from 'const/config'
import { ethers } from 'ethers'
import { useRouter } from 'next/router'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { prepareContractCall, readContract, sendTransaction, waitForReceipt } from 'thirdweb'
import { arbitrum, arbitrumSepolia } from 'thirdweb/chains'
import {
  classifyMintError,
  trackBeginCheckout,
  trackMintError,
  trackMintSuccess,
} from '@/lib/analytics/ga4'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'
import { ensureWalletOnChain, RECEIPT_WAIT_BLOCKS } from '@/lib/contributions/walletChain'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import { prefillFromPrivyUser } from '@/lib/onboarding/accountPrefill'
import { celebrate } from '@/lib/onboarding/celebrate'
import {
  evaluateCheckoutBalance,
  runPostMintNonCriticalTasks,
} from '@/lib/onboarding/citizenCheckoutState'
import { waitForPrivyAccessToken } from '@/lib/onboarding/citizenProfile'
import { priceChanged } from '@/lib/onboarding/mintErrors'
import {
  applyGasBuffer,
  DEFAULT_TEAM_IMAGE_PATH,
  estimateGasWithAPI,
  extractTokenIdFromReceipt,
  loadDefaultImageFile,
} from '@/lib/onboarding/shared-utils'
import {
  buildTeamCheckoutProgressView,
  clearCompletedTeamMint,
  clearUnresolvedTeamCheckoutPayment,
  confirmTeamPayment,
  findEarlierTeamPayment,
  payAndRecordTeamPayment,
  readCompletedTeamMint,
  RevertedTeamPaymentError,
  readUnresolvedTeamCheckoutPayment,
  shouldBlockTeamRepayment,
  TeamCheckoutSubstate,
  teamPaymentErrorMessage,
  UnconfirmedTeamPaymentError,
  UnresolvedTeamCheckoutPayment,
  withTeamPaymentLock,
  writeCompletedTeamMint,
  writeUnresolvedTeamCheckoutPayment,
} from '@/lib/onboarding/teamCheckoutState'
import { prepareTeamLogo } from '@/lib/onboarding/teamLogo'
import {
  clearTeamProfileDraftSession,
  readTeamProfileDraftFromSession,
  sameTeamProfile,
  submitNativeTeamProfile,
  TeamProfileDraft,
  TeamProfileField,
  validateTeamProfileInput,
  writeTeamProfileDraftToSession,
} from '@/lib/onboarding/teamProfile'
import { waitUntil } from '@/lib/onboarding/waitUntil'
import { pendingCardAutoSwapIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import type { OnrampProvider } from '@/lib/onramp/providerSelection'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { usePublicYearPrice } from '@/lib/subscription/citizenCheckout'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import { escapeSingleQuotes } from '@/lib/tableland/cleanData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import waitForERC721 from '@/lib/thirdweb/waitForERC721'
import { TeamData } from '@/lib/typeform/teamFormData'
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
import { useActiveAccount, useConnectWallet, useWallets } from '@/lib/wallet/hooks'
import MoonDAOTeamCreatorABI from '../../const/abis/MoonDAOTeamCreator.json'
import TeamABI from '../../const/abis/Team.json'

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60

// The only stage CreateTeamCacheV1 is written at: the profile exists.
const PROFILE_SAVED_STAGE = 2

const EMPTY_TEAM_DATA: TeamData = {
  name: '',
  description: '',
  twitter: '',
  communications: '',
  website: '',
  view: 'public',
  formResponseId: '',
}

const EMPTY_FORM: TeamProfileDraft = {
  name: '',
  email: '',
  description: '',
  website: '',
  twitter: '',
  communications: '',
  view: 'public',
}

// How long a tap on the pay button waits for each thing it depends on before it
// gives up with a message.
const PROFILE_SAVE_TIMEOUT_MS = 20_000
const WALLET_READY_TIMEOUT_MS = 20_000
const GAS_ESTIMATE_TIMEOUT_MS = 8_000
const WALLET_SWITCH_SETTLE_MS = 5_000
const WALLET_SWITCH_TIMEOUT_MS = 60_000

const WALLET_MISSING_MS = 2_500

const PAYMENT_ALREADY_OPEN =
  'A payment for this wallet is already open. Finish it in your wallet or your other tab, or reload this page.'
const PAID_ELSEWHERE =
  'This wallet just created a team in another tab. Reload this page if you want another one.'
const UPLOAD_FAILED = 'Your team files did not upload. Nothing was charged. Try again.'
const WALLET_CHANGED = 'Your wallet changed, so nothing was charged. Try again.'
const WALLET_NOT_READY =
  'Your wallet is still loading. Nothing was charged. Wait a few seconds and try again.'

/** Rejects with `message` when `work` takes longer than `timeoutMs`. */
function withTimeout<T>(work: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/**
 * thirdweb gives up on a receipt after 100 blocks, about 25 seconds on Arbitrum,
 * which is too soon to stop watching a payment that was just sent.
 */
function receiptWait(chainId: number) {
  return chainId === arbitrum.id || chainId === arbitrumSepolia.id
    ? { maxBlocksWaitTime: RECEIPT_WAIT_BLOCKS }
    : {}
}

function ipfsUriToGatewayUrl(uri: string | undefined): string | undefined {
  if (!uri) return undefined
  if (uri.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${uri.slice('ipfs://'.length)}`
  }
  return uri
}

type UseTeamCheckoutInput = {
  selectedChain: any
  priceEth?: number | null
  priceUsd?: number | null
}

export type TeamFieldError = { field: TeamProfileField; message: string }

/**
 * Everything behind the pay button on /team: saving the profile, the balance
 * check, card funding, the payment itself, and picking up again after a reload.
 */
export function useTeamCheckout({
  selectedChain,
  priceEth: priceEthProp,
  priceUsd: priceUsdProp,
}: UseTeamCheckoutInput) {
  // ===== Context & Constants =====
  const router = useRouter()
  // Team contracts only deploy on DEFAULT_CHAIN_V5 (Arbitrum in prod, Sepolia in dev).
  // Use selectedChain only when it actually hosts Team contracts (e.g. Cypress testnet).
  const teamChain = TEAM_ADDRESSES[getChainSlug(selectedChain)] ? selectedChain : DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(teamChain)
  const chainName = (teamChain?.name || 'Arbitrum').replace(' One', '')

  const account = useActiveAccount()
  const address = account?.address
  const {
    ready: privyReady,
    user: privyUser,
    authenticated: privyAuthenticated,
    logout,
  } = usePrivyAccount()
  const authenticated = Boolean(privyAuthenticated && privyUser)
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { wallets, ready: walletsReady } = useWallets()
  const { connectWallet } = useConnectWallet()
  const isClientHydrated = useClientHydrated()

  // Form state caching - restores progress across onramp redirects/reloads.
  const { setCache, restoreCache, clearCache } = useFormCache<{
    stage: number
    teamData: TeamData
    teamEmail?: string
    teamImage: SerializedFile | null
    agreedToCondition: boolean
    selectedChainSlug: string
  }>('CreateTeamCacheV1', address)

  const restoreCacheRef = useRef(restoreCache)
  useEffect(() => {
    restoreCacheRef.current = restoreCache
  }, [restoreCache])

  const getCachedForm = useCallback((addressOverride?: string) => {
    return restoreCacheRef.current(addressOverride)
  }, [])

  // ===== Pricing =====
  const { eth: livePriceEth, nonprofitEth } = usePublicYearPrice('team')
  const listedPriceEth = priceEthProp ?? livePriceEth
  // What the contract charges this wallet, which is less for a listed nonprofit or school.
  const [quotedCostWei, setQuotedCostWei] = useState<bigint | null>(null)
  // The price on the button when it was pressed. Null after a reload.
  const agreedWeiRef = useRef<bigint | null>(null)
  const teamPriceEth = quotedCostWei !== null ? Number(quotedCostWei) / 1e18 : listedPriceEth
  const {
    data: liveUsdPrice,
    isLoading: isLoadingTeamUsd,
    ethPrice: teamEthPrice,
  } = useETHPrice(teamPriceEth ?? 0, 'ETH_TO_USD')
  const listedUsdFallback =
    priceUsdProp && teamPriceEth && listedPriceEth
      ? Math.round((priceUsdProp * teamPriceEth) / listedPriceEth)
      : priceUsdProp
  const teamUsdPrice = Math.round(liveUsdPrice) || listedUsdFallback || null

  // ===== State: Form & Profile =====
  // `form` is what is on screen. `teamData` is the saved profile the payment is
  // made for, so typing never touches the gas estimate or a payment in flight.
  const [form, setForm] = useState<TeamProfileDraft>(EMPTY_FORM)
  const [fieldError, setFieldError] = useState<TeamFieldError | null>(null)
  const [teamImage, setTeamImage] = useState<File | undefined>()
  const [logoError, setLogoError] = useState<string | null>(null)
  const [isPreparingLogo, setIsPreparingLogo] = useState<boolean>(false)
  const logoRef = useRef<Promise<File | undefined> | null>(null)
  const teamImagePreviewUrl = useMemo(
    () => (teamImage ? URL.createObjectURL(teamImage) : null),
    [teamImage]
  )
  useEffect(() => {
    return () => {
      if (teamImagePreviewUrl) URL.revokeObjectURL(teamImagePreviewUrl)
    }
  }, [teamImagePreviewUrl])

  const [teamData, setTeamData] = useState<TeamData>(EMPTY_TEAM_DATA)
  const [teamEmail, setTeamEmail] = useState<string>('')
  const [agreedToCondition, setAgreedToCondition] = useState<boolean>(false)
  const [payPending, setPayPending] = useState<boolean>(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [awaitingFunds, setAwaitingFunds] = useState<boolean>(false)

  // ===== State: Checkout, Progress, Recovery & Welcome =====
  const [isLoadingMint, setIsLoadingMint] = useState<boolean>(false)
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(false)
  const [isLoadingGasEstimate, setIsLoadingGasEstimate] = useState<boolean>(false)
  const [estimatedGas, setEstimatedGas] = useState<bigint>(BigInt(0))
  const [estimatedFor, setEstimatedFor] = useState<string | null>(null)
  const [checkoutSubstate, setCheckoutSubstate] = useState<TeamCheckoutSubstate | null>(null)
  const [activeTxHash, setActiveTxHash] = useState<string | undefined>()
  const [unresolvedPayment, setUnresolvedPayment] = useState<UnresolvedTeamCheckoutPayment | null>(
    null
  )
  const [mintComplete, setMintComplete] = useState<boolean>(false)
  const [mintedTokenId, setMintedTokenId] = useState<string | null>(null)
  const [completedMintAddress, setCompletedMintAddress] = useState<string | undefined>()
  const [welcomeTeamName, setWelcomeTeamName] = useState<string>('')
  const [welcomeImageFile, setWelcomeImageFile] = useState<File | null>(null)
  const welcomeObjectUrl = useMemo(
    () => (welcomeImageFile ? URL.createObjectURL(welcomeImageFile) : null),
    [welcomeImageFile]
  )
  useEffect(() => {
    return () => {
      if (welcomeObjectUrl) URL.revokeObjectURL(welcomeObjectUrl)
    }
  }, [welcomeObjectUrl])
  const [welcomeImageUrl, setWelcomeImageUrl] = useState<string>(DEFAULT_TEAM_IMAGE_PATH)
  const [welcomeHasLogo, setWelcomeHasLogo] = useState<boolean>(false)
  const [metadataReady, setMetadataReady] = useState<boolean>(false)
  const [metadataTimedOut, setMetadataTimedOut] = useState<boolean>(false)

  // ===== State: Onramp =====
  const [onrampModalOpen, setOnrampModalOpen] = useState(false)
  const [onrampProvider, setOnrampProvider] = useState<OnrampProvider | undefined>()
  const [requiredEthAmount, setRequiredEthAmount] = useState(0)
  const resumedCardCheckoutRef = useRef(false)
  const mintInFlightRef = useRef(false)
  const payInFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const openedAtRef = useRef(Date.now())
  // Bumped to show a payment that storage knows about and this render does not.
  const [restoreRequest, setRestoreRequest] = useState(0)
  const gasEstimateIdRef = useRef(0)
  const signerAddressRef = useRef(address)
  signerAddressRef.current = address

  // ===== Refs =====
  const teamCheckoutTracked = useRef(false)
  const paidWithCardRef = useRef(false)
  const hasRestoredFormDataRef = useRef(false)
  const savedEmailRef = useRef('')
  const profileUserIdRef = useRef<string | undefined>()

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (router.isReady && router.query.onrampSuccess === 'true') {
      paidWithCardRef.current = true
    }
  }, [router.isReady, router.query.onrampSuccess])

  useEffect(() => {
    if (teamCheckoutTracked.current) return
    if (teamPriceEth == null || isLoadingTeamUsd) return
    if (teamPriceEth > 0 && !teamEthPrice && !Number(liveUsdPrice)) return
    const valueUsd =
      teamPriceEth > 0 && teamEthPrice
        ? Math.round(teamPriceEth * teamEthPrice)
        : Math.round(Number(liveUsdPrice) || teamUsdPrice || 0)
    teamCheckoutTracked.current = true
    trackBeginCheckout({
      plan: 'team',
      payment_method: paidWithCardRef.current ? 'card' : 'crypto',
      value_eth: teamPriceEth,
      value: valueUsd,
    })
  }, [teamPriceEth, isLoadingTeamUsd, teamEthPrice, liveUsdPrice, teamUsdPrice])

  // ===== Custom Hooks =====
  const { effectiveGasPrice } = useGasPrice(teamChain)

  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
    chain: teamChain,
  })

  const teamCreatorContract = useContract({
    address: TEAM_CREATOR_ADDRESSES[chainSlug],
    abi: MoonDAOTeamCreatorABI,
    chain: teamChain,
  })

  const {
    nativeBalanceWei,
    walletChain,
    refetch: refetchNativeBalance,
    fetchFreshBalance,
  } = useNativeBalance()

  // ===== Internal Helper Functions =====

  const pinHatMetadata = useCallback(
    async (name: string, description: string, role: string, accessToken: string | null) => {
      const metadataBlob = new Blob(
        [
          JSON.stringify({
            type: '1.0',
            data: {
              name: `${name} ${role}`,
              description,
            },
          }),
        ],
        { type: 'application/json' }
      )
      const { cid } = await pinBlobOrFile(metadataBlob, undefined, {
        silent: true,
        accessToken,
      })
      return cid
    },
    []
  )

  const serializeForStorage = useCallback(async (file: File | undefined | null) => {
    if (!file) return null
    try {
      const compressed = (await compressImageForStorage(file)) as File
      return await fileToBase64(compressed)
    } catch {
      return null
    }
  }, [])

  const restoreImageFromCache = useCallback((imageData: SerializedFile | null | undefined) => {
    if (imageData && isSerializedFile(imageData)) {
      setTeamImage(base64ToFile(imageData))
      return true
    }
    return false
  }, [])

  const resetProfile = useCallback(() => {
    setForm(EMPTY_FORM)
    setFieldError(null)
    setPayError(null)
    setTeamData(EMPTY_TEAM_DATA)
    setTeamEmail('')
    savedEmailRef.current = ''
    setTeamImage(undefined)
    setLogoError(null)
    logoRef.current = null
    setAgreedToCondition(false)
    hasRestoredFormDataRef.current = false
    clearTeamProfileDraftSession()
  }, [])

  const finalizeSuccessfulMint = useCallback(
    (params: {
      tokenId: string
      txHash: string
      teamName: string
      description: string
      imageUri: string
      hasLogo: boolean
      costWei?: bigint
      receipt?: any
    }) => {
      if (params.receipt && params.costWei !== undefined) {
        trackMintSuccess({
          plan: 'team',
          receipt: params.receipt,
          memberWei: params.costWei,
          payment_method: paidWithCardRef.current ? 'card' : 'crypto',
        })
      }

      clearUnresolvedTeamCheckoutPayment(address)
      setUnresolvedPayment(null)
      setActiveTxHash(params.txHash)
      setCheckoutSubstate('complete')
      setMintedTokenId(params.tokenId)
      setWelcomeTeamName(params.teamName || 'Your team')
      setWelcomeImageFile(teamImage ?? null)
      setWelcomeImageUrl(
        params.hasLogo
          ? ipfsUriToGatewayUrl(params.imageUri) || DEFAULT_TEAM_IMAGE_PATH
          : DEFAULT_TEAM_IMAGE_PATH
      )
      setWelcomeHasLogo(params.hasLogo)
      setMetadataReady(false)
      setMetadataTimedOut(false)
      setMintComplete(true)
      setIsLoadingMint(false)
      setIsCheckingStatus(false)
      // Clear the completed wallet's form state immediately so a subsequent
      // wallet switch can never reuse its profile or private `formResponseId`.
      resetProfile()
      clearCache()
      if (address) {
        setCompletedMintAddress(address)
        writeCompletedTeamMint({
          address,
          tokenId: params.tokenId,
          txHash: params.txHash,
          teamName: params.teamName || 'Your team',
          imageUri: params.imageUri || undefined,
          hasLogo: params.hasLogo,
          completedAt: Date.now(),
        })
      }
      celebrate()

      // Non-critical announcement runs in the background and can never block
      // the welcome screen or re-enable repayment.
      const teamPrettyLink = generatePrettyLink(params.teamName || `team-${params.tokenId}`)
      void runPostMintNonCriticalTasks([
        {
          name: 'discord-notify-new-team',
          run: () =>
            sendOnchainNotification(
              '/api/discord/notify-new-team',
              {
                txHash: params.txHash,
                tokenId: params.tokenId,
                teamName: params.teamName,
                prettyLink: teamPrettyLink,
                image: params.imageUri,
                description: params.description,
              },
              { label: 'notify-new-team' }
            ),
        },
      ])
    },
    [address, clearCache, resetProfile, teamImage]
  )

  // Poll Tableland metadata silently in the background once the welcome step
  // opens so clicking "Go to your team page" never hits a 404.
  useEffect(() => {
    if (!mintComplete || !mintedTokenId || !teamContract) return
    let cancelled = false

    ;(async () => {
      try {
        await waitForERC721(teamContract, Number(mintedTokenId))
        if (!cancelled) setMetadataReady(true)
      } catch (err) {
        console.error('Team NFT metadata not indexed within timeout:', err)
        if (!cancelled) setMetadataTimedOut(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [mintComplete, mintedTokenId, teamContract])

  // ===== Profile Form =====

  const accountEmail = authenticated ? prefillFromPrivyUser(privyUser).email : ''

  const setField = useCallback(
    <K extends TeamProfileField | 'view'>(field: K, value: TeamProfileDraft[K]) => {
      setForm((prev) => {
        const next = { ...prev, [field]: value }
        writeTeamProfileDraftToSession(next)
        return next
      })
      setFieldError((prev) => (prev?.field === field ? null : prev))
      setPayError(null)
    },
    []
  )

  const chooseLogo = useCallback((file: File) => {
    setLogoError(null)
    setPayError(null)
    setIsPreparingLogo(true)
    const prepared: Promise<File | undefined> = prepareTeamLogo(file)
      .then((logo) => {
        if (logoRef.current === prepared) setTeamImage(logo)
        return logo
      })
      .catch((err) => {
        console.error('Could not read the team logo:', err)
        if (logoRef.current === prepared) {
          setLogoError('We could not read that image. Try a PNG or JPG.')
        }
        return undefined
      })
      .finally(() => {
        if (logoRef.current === prepared) setIsPreparingLogo(false)
      })
    logoRef.current = prepared
  }, [])

  const signOut = useCallback(async () => {
    resetProfile()
    await logout()
  }, [resetProfile, logout])

  useEffect(() => {
    if (!isClientHydrated) return
    const draft = readTeamProfileDraftFromSession()
    if (draft) setForm((prev) => (prev.name ? prev : draft))
  }, [isClientHydrated])

  // A saved profile belongs to the account that saved it. Someone else signing
  // in on this tab starts blank.
  const privyUserId = authenticated ? privyUser?.id : undefined
  useEffect(() => {
    if (!privyUserId) return
    if (profileUserIdRef.current && profileUserIdRef.current !== privyUserId) resetProfile()
    profileUserIdRef.current = privyUserId
  }, [privyUserId, resetProfile])

  // Restore any unresolved submitted transaction OR recently completed mint so
  // refreshing /team never reopens a blank paid creation flow for a Team that
  // was just submitted or minted.
  useEffect(() => {
    if (!isClientHydrated || !address) return
    const isStaleWalletMint =
      mintComplete &&
      completedMintAddress !== undefined &&
      completedMintAddress.toLowerCase() !== address.toLowerCase()

    const saved = readUnresolvedTeamCheckoutPayment(address)
    if (saved) {
      setUnresolvedPayment(saved)
      setActiveTxHash(saved.txHash)
      setCheckoutSubstate('recovery_unverified_tx')
      setMintComplete(false)
      setMintedTokenId(null)
      setCompletedMintAddress(undefined)
      setMetadataReady(false)
      setMetadataTimedOut(false)
      if (isStaleWalletMint) {
        setWelcomeTeamName('')
        setWelcomeImageFile(null)
        setWelcomeImageUrl(DEFAULT_TEAM_IMAGE_PATH)
      }
      if (saved.teamName) {
        setForm((prev) => (prev.name ? prev : { ...prev, name: saved.teamName || '' }))
        setTeamData((prev) => (prev.name ? prev : { ...prev, name: saved.teamName || '' }))
      }
      return
    }

    const completed = readCompletedTeamMint(address)
    if (completed) {
      // A mint that just finished in this session already shows a local welcome
      // preview (object URL, or the bundled default flag). Re-applying the stored
      // IPFS gateway URL here drops that preview on the next render, before the
      // gateway has the file.
      const sameLiveMint =
        mintComplete &&
        mintedTokenId === completed.tokenId &&
        completedMintAddress?.toLowerCase() === address.toLowerCase()

      setUnresolvedPayment(null)
      setActiveTxHash(completed.txHash)
      setMintedTokenId(completed.tokenId)
      setCompletedMintAddress(completed.address)
      setWelcomeTeamName(completed.teamName)
      if (!sameLiveMint) {
        setWelcomeImageFile(null)
        setWelcomeImageUrl(
          (completed.hasLogo !== false && ipfsUriToGatewayUrl(completed.imageUri)) ||
            DEFAULT_TEAM_IMAGE_PATH
        )
        setWelcomeHasLogo(completed.hasLogo ?? true)
      }
      setCheckoutSubstate('complete')
      setMintComplete(true)
      return
    }

    if (isStaleWalletMint) {
      setMintComplete(false)
      setMintedTokenId(null)
      setCompletedMintAddress(undefined)
      setWelcomeTeamName('')
      setWelcomeImageFile(null)
      setWelcomeImageUrl(DEFAULT_TEAM_IMAGE_PATH)
      setMetadataReady(false)
      setMetadataTimedOut(false)
    }

    if (!isLoadingMint && (!mintComplete || isStaleWalletMint)) {
      setUnresolvedPayment(null)
      setActiveTxHash(undefined)
      setCheckoutSubstate(null)
    }
  }, [
    isClientHydrated,
    address,
    isLoadingMint,
    mintComplete,
    mintedTokenId,
    completedMintAddress,
    restoreRequest,
  ])

  // ===== Event Handlers & Callbacks =====

  const serializeCacheData = useCallback(async () => {
    const serializedTeamImage = await serializeForStorage(teamImage)
    return {
      stage: PROFILE_SAVED_STAGE,
      teamData,
      teamEmail,
      teamImage: serializedTeamImage,
      agreedToCondition,
      selectedChainSlug: chainSlug,
    }
  }, [teamData, teamEmail, teamImage, agreedToCondition, chainSlug, serializeForStorage])

  const checkBalanceSufficient = useCallback(async () => {
    if (!address) return false
    try {
      const [costRaw, fresh] = await Promise.all([
        readContract({
          contract: teamContract,
          method: 'getRenewalPrice' as string,
          params: [address, ONE_YEAR_SECONDS],
        }),
        fetchFreshBalance(),
      ])
      if (fresh?.chain && fresh.chain.id !== teamChain.id) {
        return false
      }
      const costWei = BigInt(costRaw as any)
      const balanceWei = fresh?.wei ?? nativeBalanceWei ?? BigInt(0)
      const check = evaluateCheckoutBalance({
        balanceWei,
        freeMint: false,
        payWei: costWei,
        estimatedGas,
        effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
      })
      return check.sufficient
    } catch (error) {
      console.error('Error checking balance:', error)
      return false
    }
  }, [
    address,
    teamContract,
    fetchFreshBalance,
    teamChain.id,
    nativeBalanceWei,
    estimatedGas,
    effectiveGasPrice,
  ])

  const handleFormRestore = useCallback(
    (restored: any) => {
      if (hasRestoredFormDataRef.current) return

      const formData = restored.formData || restored
      const hasProfile = !!formData?.teamData?.name
      const hasImage = !!formData?.teamImage

      if (!formData || (!hasProfile && !hasImage)) return

      hasRestoredFormDataRef.current = true

      if (hasProfile) {
        setTeamData(formData.teamData)
        setForm({
          name: formData.teamData.name,
          email: formData.teamEmail || '',
          description: formData.teamData.description || '',
          website: formData.teamData.website || '',
          twitter: formData.teamData.twitter || '',
          communications: formData.teamData.communications || '',
          view: formData.teamData.view === 'private' ? 'private' : 'public',
        })
      }
      if (typeof formData.teamEmail === 'string' && formData.teamEmail) {
        setTeamEmail(formData.teamEmail)
        savedEmailRef.current = formData.teamEmail
      }

      restoreImageFromCache(formData.teamImage)
      setAgreedToCondition(formData.agreedToCondition ?? false)
    },
    [restoreImageFromCache]
  )

  const handleCheckTeamStatus = useCallback(async () => {
    if (!unresolvedPayment?.txHash || isCheckingStatus) return

    setIsCheckingStatus(true)
    setCheckoutSubstate('checking_status')

    try {
      const receipt: any = await confirmTeamPayment(() =>
        waitForReceipt({
          client,
          chain: teamChain,
          transactionHash: unresolvedPayment.txHash as `0x${string}`,
        })
      )

      const tokenId = extractTokenIdFromReceipt(receipt)
      if (!tokenId) {
        const updated: UnresolvedTeamCheckoutPayment = {
          ...unresolvedPayment,
          errorMessage:
            'Your payment is confirmed, but we could not find your team yet. Try again in a minute, or contact support.',
        }
        writeUnresolvedTeamCheckoutPayment(updated)
        setUnresolvedPayment(updated)
        setCheckoutSubstate('recovery_unverified_tx')
        return
      }

      finalizeSuccessfulMint({
        tokenId,
        txHash: unresolvedPayment.txHash,
        teamName: unresolvedPayment.teamName || teamData.name,
        description: unresolvedPayment.description || teamData.description,
        imageUri: unresolvedPayment.imageUri || '',
        hasLogo: unresolvedPayment.hasLogo ?? Boolean(teamImage),
        receipt,
      })
    } catch (err: any) {
      console.error('Team status check failed:', err)
      if (err instanceof RevertedTeamPaymentError) {
        clearUnresolvedTeamCheckoutPayment(address)
        setUnresolvedPayment(null)
        setActiveTxHash(undefined)
        setCheckoutSubstate(null)
        setPayError(err.message)
        return
      }
      const updated: UnresolvedTeamCheckoutPayment = {
        ...unresolvedPayment,
        errorMessage: new UnconfirmedTeamPaymentError().message,
      }
      writeUnresolvedTeamCheckoutPayment(updated)
      setUnresolvedPayment(updated)
      setCheckoutSubstate('recovery_unverified_tx')
    } finally {
      setIsCheckingStatus(false)
    }
  }, [
    unresolvedPayment,
    isCheckingStatus,
    teamChain,
    address,
    finalizeSuccessfulMint,
    teamData.name,
    teamData.description,
    teamImage,
  ])

  const callMint = useCallback(async () => {
    if (!account || !address) {
      setPayError(WALLET_NOT_READY)
      return
    }

    if (
      shouldBlockTeamRepayment({
        isLoadingMint,
        mintComplete,
        unresolvedPayment,
      })
    ) {
      return
    }

    if (mintInFlightRef.current) {
      return
    }
    mintInFlightRef.current = true
    try {
      const ran = await withTeamPaymentLock(address, async () => {
        // Storage, not state: another tab, or this page before it was left, may
        // have paid since the last render.
        const earlier = findEarlierTeamPayment(address, openedAtRef.current)
        if (earlier === 'recorded') setRestoreRequest((count) => count + 1)
        if (earlier === 'elsewhere') setPayError(PAID_ELSEWHERE)
        if (earlier) return

        setIsLoadingMint(true)
        setPayError(null)
        setCheckoutSubstate('checking_balance')
        let mintReported = false
        let sendRequested = false
        let submittedTxHash: string | undefined
        let uploadedImageUri = ''

        try {
          const [costRaw, freshBalance] = await Promise.all([
            readContract({
              contract: teamContract,
              method: 'getRenewalPrice' as string,
              params: [address, ONE_YEAR_SECONDS],
            }),
            fetchFreshBalance(),
          ])

          if (freshBalance?.chain && freshBalance.chain.id !== teamChain.id) {
            setCheckoutSubstate(null)
            setIsLoadingMint(false)
            setPayError(`Switch your wallet to ${chainName} and try again.`)
            return
          }

          const costWei = BigInt(costRaw as any)
          if (agreedWeiRef.current !== null && costWei !== agreedWeiRef.current) {
            setQuotedCostWei(costWei)
            setCheckoutSubstate(null)
            setIsLoadingMint(false)
            setPayError(priceChanged(costWei))
            return
          }
          const balanceWei = freshBalance?.wei ?? nativeBalanceWei ?? BigInt(0)
          const balanceCheck = evaluateCheckoutBalance({
            balanceWei,
            freeMint: false,
            payWei: costWei,
            estimatedGas,
            effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
          })

          if (!balanceCheck.sufficient) {
            const shortfallEth = Number(ethers.utils.formatEther(balanceCheck.shortfallWei))
            const requiredAmount = Math.max(shortfallEth * 1.15, 0.001)
            paidWithCardRef.current = true
            setRequiredEthAmount(requiredAmount)
            setOnrampModalOpen(true)
            setCheckoutSubstate(null)
            setIsLoadingMint(false)
            return
          }

          setCheckoutSubstate('preparing_team')

          let adminHatCid: string
          let managerHatCid: string
          let memberHatCid: string
          try {
            const accessToken = await waitForPrivyAccessToken()
            ;[adminHatCid, managerHatCid, memberHatCid] = await Promise.all([
              pinHatMetadata(teamData.name, teamData.description, 'Admin', accessToken),
              pinHatMetadata(teamData.name, teamData.description, 'Manager', accessToken),
              pinHatMetadata(teamData.name, teamData.description, 'Member', accessToken),
            ])

            const imageToUse =
              teamImage ?? (await loadDefaultImageFile(DEFAULT_TEAM_IMAGE_PATH, 'team-default.png'))
            const renamedTeamImage = renameFile(imageToUse, `${teamData.name} Team Image`)
            const { cid } = await pinBlobOrFile(renamedTeamImage, undefined, {
              silent: true,
              accessToken,
            })
            uploadedImageUri = `ipfs://${cid}`
          } catch (err) {
            console.error('Team upload failed:', err)
            trackMintError({ plan: 'team', error_type: 'network', step: 'ipfs' })
            setCheckoutSubstate(null)
            setIsLoadingMint(false)
            setPayError(UPLOAD_FAILED)
            return
          }

          // Add MoonDAO stewards as co-signers on the team Safe (the creator is
          // added as the first owner by the contract). Filter the creator out to
          // avoid a duplicate-owner revert if a steward is creating the team.
          const defaultSigners = DEFAULT_TEAM_MULTISIG_SIGNERS.filter(
            (signer) => signer.toLowerCase() !== address.toLowerCase()
          )

          const transaction = prepareContractCall({
            contract: teamCreatorContract,
            method: 'createMoonDAOTeam' as string,
            params: [
              {
                adminHatURI: 'ipfs://' + adminHatCid,
                managerHatURI: 'ipfs://' + managerHatCid,
                memberHatURI: 'ipfs://' + memberHatCid,
              },
              {
                // Escape single quotes so an apostrophe in any field can't produce
                // malformed SQL that the Tableland validator silently rejects.
                name: escapeSingleQuotes(teamData.name),
                bio: escapeSingleQuotes(teamData.description),
                image: uploadedImageUri,
                twitter: escapeSingleQuotes(teamData.twitter),
                communications: escapeSingleQuotes(teamData.communications),
                website: escapeSingleQuotes(teamData.website),
                _view: teamData.view,
                formId: escapeSingleQuotes(teamData.formResponseId),
              },
              defaultSigners,
            ],
            value: costWei,
          })

          // Someone who left before the wallet was asked has not agreed to pay.
          if (!mountedRef.current) return
          // The price, balance and signer above are for the wallet this started with.
          if (signerAddressRef.current !== address) {
            setCheckoutSubstate(null)
            setIsLoadingMint(false)
            setPayError(signerAddressRef.current ? WALLET_CHANGED : null)
            return
          }

          setCheckoutSubstate('confirming_payment')
          sendRequested = true
          // Stays on `confirming_payment` (`safeToLeave: false`) until the
          // receipt confirms it.
          const { receipt, payment: pendingRecord } = await payAndRecordTeamPayment<any>({
            send: async () => (await sendTransaction({ transaction, account })).transactionHash,
            record: (txHash) => ({
              kind: 'tx_submitted_unverified',
              address,
              txHash,
              chainId: teamChain.id,
              chainName,
              teamName: teamData.name,
              imageUri: uploadedImageUri,
              hasLogo: Boolean(teamImage),
              description: teamData.description,
              submittedAt: Date.now(),
            }),
            onRecorded: (payment) => {
              submittedTxHash = payment.txHash
              setActiveTxHash(payment.txHash)
              setUnresolvedPayment(payment)
            },
            wait: (txHash) =>
              waitForReceipt({
                client,
                chain: teamChain,
                transactionHash: txHash as `0x${string}`,
                ...receiptWait(teamChain.id),
              }),
          })

          setCheckoutSubstate('payment_confirmed')

          const tokenId = extractTokenIdFromReceipt(receipt)
          if (!tokenId) {
            trackMintError({ plan: 'team', error_type: 'unknown', step: 'confirm' })
            const updated: UnresolvedTeamCheckoutPayment = {
              ...pendingRecord,
              errorMessage: 'Your payment is confirmed, but we could not find your team yet.',
            }
            writeUnresolvedTeamCheckoutPayment(updated)
            setUnresolvedPayment(updated)
            setCheckoutSubstate('recovery_unverified_tx')
            setIsLoadingMint(false)
            return
          }

          mintReported = true
          finalizeSuccessfulMint({
            tokenId,
            txHash: pendingRecord.txHash,
            teamName: teamData.name,
            description: teamData.description,
            imageUri: uploadedImageUri,
            hasLogo: Boolean(teamImage),
            costWei,
            receipt,
          })
        } catch (err: any) {
          console.error(err)
          const reverted = err instanceof RevertedTeamPaymentError
          if (!mintReported) {
            trackMintError(
              reverted
                ? { plan: 'team', error_type: 'revert', step: 'confirm' }
                : { plan: 'team', error_type: classifyMintError(err), step: 'mint' }
            )
          }

          if (reverted) {
            setUnresolvedPayment(null)
            setActiveTxHash(undefined)
            setCheckoutSubstate(null)
            setPayError(err.message)
          } else if (submittedTxHash) {
            // Transaction was already submitted — keep repayment locked and guide
            // the user through non-destructive status verification.
            const recoveryRecord: UnresolvedTeamCheckoutPayment = {
              kind: 'tx_submitted_unverified',
              address,
              txHash: submittedTxHash,
              chainId: teamChain.id,
              chainName,
              teamName: teamData.name,
              imageUri: uploadedImageUri,
              hasLogo: Boolean(teamImage),
              description: teamData.description,
              errorMessage: new UnconfirmedTeamPaymentError().message,
              submittedAt: Date.now(),
            }
            writeUnresolvedTeamCheckoutPayment(recoveryRecord)
            setUnresolvedPayment(recoveryRecord)
            setCheckoutSubstate('recovery_unverified_tx')
          } else {
            setCheckoutSubstate(null)
            setPayError(teamPaymentErrorMessage(err, sendRequested))
          }
          setIsLoadingMint(false)
        }
      })
      if (!ran) setPayError(PAYMENT_ALREADY_OPEN)
    } finally {
      mintInFlightRef.current = false
    }
  }, [
    account,
    address,
    isLoadingMint,
    mintComplete,
    unresolvedPayment,
    teamContract,
    fetchFreshBalance,
    teamChain,
    chainName,
    nativeBalanceWei,
    estimatedGas,
    effectiveGasPrice,
    pinHatMetadata,
    teamData,
    teamImage,
    teamCreatorContract,
    finalizeSuccessfulMint,
  ])

  const estimateMintGas = useCallback(async () => {
    if (!address || !teamContract || !teamCreatorContract) return

    // The estimate for a saved profile replaces the one made before it existed,
    // whichever answers first.
    const estimateId = ++gasEstimateIdRef.current
    const isCurrent = () => gasEstimateIdRef.current === estimateId
    setIsLoadingGasEstimate(true)

    try {
      const costRaw: any = await readContract({
        contract: teamContract,
        method: 'getRenewalPrice' as string,
        params: [address, ONE_YEAR_SECONDS],
      })
      const costWei = BigInt(costRaw)
      if (isCurrent()) setQuotedCostWei(costWei)

      const transaction = prepareContractCall({
        contract: teamCreatorContract,
        method: 'createMoonDAOTeam' as string,
        params: [
          {
            adminHatURI: 'ipfs://placeholder',
            managerHatURI: 'ipfs://placeholder',
            memberHatURI: 'ipfs://placeholder',
          },
          {
            name: escapeSingleQuotes(teamData.name || 'Team'),
            bio: escapeSingleQuotes(teamData.description),
            image: 'ipfs://placeholder',
            twitter: escapeSingleQuotes(teamData.twitter),
            communications: escapeSingleQuotes(teamData.communications),
            website: escapeSingleQuotes(teamData.website),
            _view: teamData.view,
            formId: escapeSingleQuotes(teamData.formResponseId || '0000'),
          },
          DEFAULT_TEAM_MULTISIG_SIGNERS.filter(
            (signer) => signer.toLowerCase() !== address.toLowerCase()
          ),
        ],
        value: costWei,
      })

      let gasEstimate: bigint = BigInt(0)

      try {
        const txData =
          typeof transaction.data === 'function' ? await transaction.data() : transaction.data

        if (!txData) {
          throw new Error('Transaction data is undefined')
        }

        gasEstimate = await estimateGasWithAPI({
          chainId: teamChain.id,
          from: address,
          to: TEAM_CREATOR_ADDRESSES[chainSlug],
          data: txData,
          value: `0x${costWei.toString(16)}`,
        })
      } catch (estimationError: any) {
        console.error('Gas estimation error:', estimationError)
        gasEstimate = BigInt(350000)
      }

      if (!isCurrent()) return
      const gasWithBuffer = applyGasBuffer(gasEstimate, 130)
      setEstimatedGas(gasWithBuffer)
      setEstimatedFor(teamData.formResponseId)
      setIsLoadingGasEstimate(false)
    } catch (error) {
      console.error('Error estimating gas:', error instanceof Error ? error.message : error)
      if (!isCurrent()) return
      const fallbackGas = BigInt(350000)
      const bufferedFallback = applyGasBuffer(fallbackGas, 150)
      setEstimatedGas(bufferedFallback)
      setEstimatedFor(teamData.formResponseId)
      setIsLoadingGasEstimate(false)
    }
  }, [
    address,
    teamData.name,
    teamData.description,
    teamData.twitter,
    teamData.communications,
    teamData.website,
    teamData.view,
    teamData.formResponseId,
    teamContract,
    teamCreatorContract,
    teamChain,
    chainSlug,
  ])

  // ===== Side Effects =====

  useEffect(() => {
    if (authenticated && address && !mintComplete) {
      estimateMintGas()
    }
  }, [authenticated, address, mintComplete, estimateMintGas])

  const profileSaved = Boolean(teamData.formResponseId)

  useEffect(() => {
    if (profileSaved && agreedToCondition && address && !mintComplete) {
      const performCache = async () => {
        const cacheData = await serializeCacheData()
        setCache(cacheData, PROFILE_SAVED_STAGE)
      }
      performCache()
    }
  }, [agreedToCondition, profileSaved, address, mintComplete, serializeCacheData, setCache])

  // Card checkout converts USDC to ETH inside the funding modal. A 3-D Secure
  // reload closes that modal, so reopen it and let the saved intent finish.
  useEffect(() => {
    if (resumedCardCheckoutRef.current || !address) return
    // Minting needs the restored profile. Opening the modal first can swap and
    // submit before the cached name and terms are back.
    if (!teamData.name || !agreedToCondition) return
    if (
      !pendingCardAutoSwapIntent(readOnrampReturnIntent(), {
        address,
        chainSlug,
        context: 'team',
      })
    ) {
      return
    }
    resumedCardCheckoutRef.current = true
    setOnrampProvider('card')
    setOnrampModalOpen(true)
  }, [address, chainSlug, teamData.name, agreedToCondition])

  useOnrampAutoTransaction({
    address,
    context: 'team',
    expectedChainSlug: chainSlug,
    refetchNativeBalance,
    onTransaction: callMint,
    onFormRestore: handleFormRestore,
    checkBalanceSufficient,
    shouldProceed: (restored) => {
      const formData = restored.formData || restored
      const imageUsable =
        !formData.teamImage ||
        isSerializedFile(formData.teamImage) ||
        formData.teamImage !== 'PENDING_SERIALIZATION'
      return !!formData.agreedToCondition && imageUsable
    },
    restoreCache: getCachedForm,
    getChainSlugFromCache: (restored) => restored?.formData?.selectedChainSlug,
    setSelectedWallet,
    // Runs once the return from card checkout is verified, just before the wait
    // for its funds.
    waitForReady: () => {
      setAwaitingFunds(true)
      const gasEstimateReady = !isLoadingGasEstimate && estimatedGas > BigInt(0)
      const gasPriceReady = effectiveGasPrice !== undefined && effectiveGasPrice > BigInt(0)
      return gasEstimateReady && gasPriceReady
    },
  })

  // ===== Computed Values =====

  const repaymentBlocked = shouldBlockTeamRepayment({
    isLoadingMint,
    mintComplete,
    unresolvedPayment,
  })

  const progressView = useMemo(() => {
    if (!checkoutSubstate) return null
    return buildTeamCheckoutProgressView({
      substate: checkoutSubstate,
      chainName,
      txHash: activeTxHash || unresolvedPayment?.txHash,
      chainId: unresolvedPayment?.chainId || teamChain.id,
      errorMessage: unresolvedPayment?.errorMessage,
    })
  }, [checkoutSubstate, chainName, activeTxHash, unresolvedPayment, teamChain.id])

  // ===== Paying =====

  // `pay` waits across renders, so it reads the newest values from here.
  const latest = {
    account,
    wallets,
    privyReady,
    authenticated,
    accountEmail,
    teamData,
    teamImage,
    callMint,
    gasReady: estimatedGas > BigInt(0) && estimatedFor === teamData.formResponseId,
    walletChainId: Number(
      wallets
        .find((wallet) => wallet.address?.toLowerCase() === address?.toLowerCase())
        ?.chainId?.split(':')[1]
    ),
  }
  const latestRef = useRef(latest)
  latestRef.current = latest

  /** Moves the signing wallet to the team's chain and waits for its new signer. */
  const prepareWallet = async () => {
    const ready = await waitUntil(
      () => Boolean(latestRef.current.account?.address),
      WALLET_READY_TIMEOUT_MS
    )
    const accountBefore = latestRef.current.account
    if (!ready || !accountBefore) throw new Error(WALLET_NOT_READY)

    const chainBefore = latestRef.current.walletChainId
    await withTimeout(
      ensureWalletOnChain(latestRef.current.wallets, accountBefore.address, teamChain),
      WALLET_SWITCH_TIMEOUT_MS,
      `Your wallet did not answer. Open it, switch to ${chainName}, and try again.`
    )
    if (!Number.isFinite(chainBefore) || chainBefore === teamChain.id) {
      return accountBefore.address
    }
    // The old signer is tied to the network it was created on.
    await waitUntil(
      () =>
        latestRef.current.walletChainId === teamChain.id &&
        latestRef.current.account !== accountBefore,
      WALLET_SWITCH_SETTLE_MS
    )
    return accountBefore.address
  }

  const pay = async () => {
    if (payInFlightRef.current || mintInFlightRef.current || repaymentBlocked) return

    setPayError(null)
    const validate = (email: string) =>
      validateTeamProfileInput({ ...form, email: email || form.email })
    const reject = (failed: { field: TeamProfileField; error: string }) =>
      setFieldError({ field: failed.field, message: failed.error })

    let profile = validate(accountEmail)
    // Until Privy has loaded, a missing email only means we do not know it yet.
    const emailPending = !privyReady && !profile.ok && profile.field === 'email'
    if (!profile.ok && !emailPending) {
      reject(profile)
      return
    }
    setFieldError(null)

    payInFlightRef.current = true
    agreedWeiRef.current = quotedCostWei
    setAgreedToCondition(true)
    setPayPending(true)
    try {
      if (!privyReady) {
        const loaded = await waitUntil(() => latestRef.current.privyReady, WALLET_READY_TIMEOUT_MS)
        if (!loaded) throw new Error(WALLET_NOT_READY)
        profile = validate(latestRef.current.accountEmail)
      }
      // A session that had run out goes back to the sign-in step.
      if (!latestRef.current.authenticated) return
      if (!profile.ok) {
        reject(profile)
        return
      }
      const { ok, ...details } = profile
      const alreadySaved =
        Boolean(teamData.formResponseId) &&
        savedEmailRef.current === details.email &&
        sameTeamProfile(teamData, details)

      const saveProfile = async (): Promise<TeamData> => {
        if (alreadySaved) return teamData
        const saved = await withTimeout(
          submitNativeTeamProfile(details),
          PROFILE_SAVE_TIMEOUT_MS,
          'Saving your team took too long. Nothing was charged. Try again.'
        )
        savedEmailRef.current = saved.email
        setTeamEmail(saved.email)
        setTeamData(saved.teamData)
        return saved.teamData
      }

      const [saved, payer, logo] = await Promise.all([
        saveProfile(),
        prepareWallet(),
        logoRef.current,
      ])

      // The mint reads the saved profile and its gas estimate from state.
      await waitUntil(
        () =>
          latestRef.current.teamData.formResponseId === saved.formResponseId &&
          (!logo || latestRef.current.teamImage === logo),
        WALLET_SWITCH_SETTLE_MS
      )
      await waitUntil(() => latestRef.current.gasReady, GAS_ESTIMATE_TIMEOUT_MS)

      if (!mountedRef.current || !latestRef.current.authenticated) return
      if (latestRef.current.account?.address !== payer) throw new Error(WALLET_CHANGED)
      if (latestRef.current.teamData.formResponseId !== saved.formResponseId) {
        throw new Error('Your team was not saved. Nothing was charged. Try again.')
      }
      await latestRef.current.callMint()
    } catch (err: any) {
      console.error('Could not start the team payment:', err)
      setPayError(teamPaymentErrorMessage(err, false))
    } finally {
      payInFlightRef.current = false
      setPayPending(false)
    }
  }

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
    const timer = setTimeout(() => setWalletMissing(true), WALLET_MISSING_MS)
    return () => clearTimeout(timer)
  }, [noWallet])

  const canPayFromWallet =
    quotedCostWei !== null &&
    nativeBalanceWei !== undefined &&
    walletChain?.id === teamChain.id &&
    estimatedGas > BigInt(0) &&
    evaluateCheckoutBalance({
      balanceWei: nativeBalanceWei,
      freeMint: false,
      payWei: quotedCostWei,
      estimatedGas,
      effectiveGasPrice: effectiveGasPrice ?? BigInt(0),
    }).sufficient

  const flushCache = async () => {
    const cacheData = await serializeCacheData()
    setCache(cacheData, PROFILE_SAVED_STAGE)
  }

  const leaveWelcome = (path: string) => {
    clearCompletedTeamMint(completedMintAddress)
    clearCompletedTeamMint(address)
    router.push(path)
  }

  const showsProgress =
    checkoutSubstate !== null &&
    checkoutSubstate !== 'checking_balance' &&
    checkoutSubstate !== 'complete'
  const isWelcome = Boolean(mintComplete && mintedTokenId)

  return {
    ready: privyReady,
    authenticated,
    address,
    signOut,
    connectWallet: walletMissing ? () => connectWallet() : undefined,
    accountEmail,
    chainName,
    step: isWelcome
      ? ('welcome' as const)
      : showsProgress
      ? ('progress' as const)
      : ('pay' as const),

    form,
    setField,
    fieldError,
    chooseLogo,
    logoError,
    isPreparingLogo,
    hasLogo: isWelcome ? welcomeHasLogo : Boolean(teamImage),

    priceEth: teamPriceEth,
    priceUsd: teamUsdPrice,
    /** What listed nonprofits and schools pay. Null when there is no such price, or this wallet has it. */
    nonprofitPrice:
      nonprofitEth && teamPriceEth && teamPriceEth > nonprofitEth * 1.001
        ? teamEthPrice
          ? `about $${Math.round(nonprofitEth * teamEthPrice)}`
          : `${Number(nonprofitEth.toFixed(4))} ETH`
        : null,
    canPayFromWallet,

    pay,
    payError,
    isPaying: payPending || isLoadingMint || (awaitingFunds && returningFromCard),
    awaitingFunds: awaitingFunds && returningFromCard,

    progressView,
    checkStatus: handleCheckTeamStatus,
    isCheckingStatus,

    // The card at the top of every step.
    cardName: isWelcome ? welcomeTeamName : form.name || teamData.name,
    cardImageUrl: isWelcome
      ? welcomeObjectUrl || welcomeImageUrl
      : teamImagePreviewUrl ||
        (unresolvedPayment?.hasLogo && ipfsUriToGatewayUrl(unresolvedPayment.imageUri)) ||
        DEFAULT_TEAM_IMAGE_PATH,

    welcome: {
      metadataReady,
      metadataTimedOut,
      goToTeamPage: () => leaveWelcome(`/team/${mintedTokenId}`),
      goToNetwork: () => leaveWelcome('/network'),
    },
    close: () => (isWelcome ? leaveWelcome('/') : router.push('/')),

    fundModal: address
      ? {
          enabled: onrampModalOpen,
          setEnabled: setOnrampModalOpen,
          address,
          selectedChain: teamChain,
          ethAmount: requiredEthAmount,
          isWaitingForGasEstimate: isLoadingGasEstimate,
          context: 'team',
          defaultProvider: onrampProvider,
          agreed: agreedToCondition,
          selectedWallet,
          onExit: () => {
            setIsLoadingMint(false)
          },
          onBeforeNavigate: flushCache,
          onMoonPayBeforeOpen: flushCache,
          checkBalanceSufficient,
          refetchBalance: async () => {
            await refetchNativeBalance()
          },
          onBalanceSufficient: () => {
            setOnrampModalOpen(false)
            callMint()
          },
        }
      : null,
  }
}
