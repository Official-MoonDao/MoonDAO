import { XMarkIcon } from '@heroicons/react/24/outline'
import { useLogin } from '@privy-io/react-auth'
import confetti from 'canvas-confetti'
import {
  DEFAULT_CHAIN_V5,
  DEFAULT_TEAM_MULTISIG_SIGNERS,
  TEAM_ADDRESSES,
  TEAM_CREATOR_ADDRESSES,
} from 'const/config'
import { ethers } from 'ethers'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, readContract, sendTransaction, waitForReceipt } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import {
  classifyMintError,
  trackBeginCheckout,
  trackMintError,
  trackMintSuccess,
} from '@/lib/analytics/ga4'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'
import { useOnrampInitialStage } from '@/lib/coinbase/useOnrampInitialStage'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import {
  evaluateCheckoutBalance,
  runPostMintNonCriticalTasks,
} from '@/lib/onboarding/citizenCheckoutState'
import { extractPrivyUserEmail } from '@/lib/onboarding/citizenProfile'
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
  readCompletedTeamMint,
  readUnresolvedTeamCheckoutPayment,
  shouldBlockTeamRepayment,
  TeamCheckoutSubstate,
  UnresolvedTeamCheckoutPayment,
  writeCompletedTeamMint,
  writeUnresolvedTeamCheckoutPayment,
} from '@/lib/onboarding/teamCheckoutState'
import {
  clearTeamProfileDraftSession,
  readTeamProfileDraftFromSession,
  submitNativeTeamProfile,
  TeamProfileDraft,
  TeamProfileInput,
  TeamVisibility,
  validateTeamProfileInput,
  writeTeamProfileDraftToSession,
} from '@/lib/onboarding/teamProfile'
import { pendingCardAutoSwapIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import type { OnrampProvider } from '@/lib/onramp/providerSelection'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import { displayedYearUsd, FALLBACK_TEAM_YEAR_USD } from '@/lib/subscription/publicYearPrice'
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
import MoonDAOTeamCreatorABI from '../../const/abis/MoonDAOTeamCreator.json'
import TeamABI from '../../const/abis/Team.json'
import Container from '../layout/Container'
import ContentLayout from '../layout/ContentLayout'
import { ExpandedFooter } from '../layout/ExpandedFooter'
import { Steps } from '../layout/Steps'
import { FundOnrampModal } from '../onramp/FundOnrampModal'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { DataOverview } from './DataOverview'
import SignupPrice from './SignupPrice'
import { TeamCheckoutProgress } from './TeamCheckoutProgress'
import TeamProfileStep from './TeamProfileStep'
import { TeamWelcomeModal } from './TeamWelcomeModal'
import { TermsCheckbox } from './TermsCheckbox'

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60

const EMPTY_TEAM_DATA: TeamData = {
  name: '',
  description: '',
  twitter: '',
  communications: '',
  website: '',
  view: 'public',
  formResponseId: '',
}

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

function ipfsUriToGatewayUrl(uri: string | undefined): string | undefined {
  if (!uri) return undefined
  if (uri.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${uri.slice('ipfs://'.length)}`
  }
  return uri
}

type CreateTeamProps = {
  selectedChain: any
  setSelectedTier: Function
  priceEth?: number | null
  priceUsd?: number
}

export default function CreateTeam({
  selectedChain,
  setSelectedTier,
  priceEth: priceEthProp,
  priceUsd: priceUsdProp,
}: CreateTeamProps) {
  // ===== Context & Constants =====
  const router = useRouter()
  // Team contracts only deploy on DEFAULT_CHAIN_V5 (Arbitrum in prod, Sepolia in dev).
  // Use selectedChain only when it actually hosts Team contracts (e.g. Cypress testnet).
  const teamChain = TEAM_ADDRESSES[getChainSlug(selectedChain)] ? selectedChain : DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(teamChain)
  const chainName = teamChain?.name || 'Arbitrum'

  const account = useActiveAccount()
  const address = account?.address
  const { user: privyUser, authenticated: privyAuthenticated } = usePrivyAccount()
  const isGuest = Boolean(privyUser?.isGuest)
  const authenticated = Boolean(privyAuthenticated && privyUser && !isGuest)
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { login } = useLogin()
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

  const { getAddressFromJWT } = useOnrampJWT()

  const restoreCacheRef = useRef(restoreCache)
  useEffect(() => {
    restoreCacheRef.current = restoreCache
  }, [restoreCache])

  const getCachedForm = useCallback((addressOverride?: string) => {
    return restoreCacheRef.current(addressOverride)
  }, [])

  const restoredStage = useOnrampInitialStage(address, getCachedForm, 1, 2, getAddressFromJWT)

  // ===== Pricing =====
  const livePriceEth = usePublicYearEth('team')
  const teamPriceEth = priceEthProp ?? livePriceEth
  const {
    data: liveUsdPrice,
    isLoading: isLoadingTeamUsd,
    ethPrice: teamEthPrice,
  } = useETHPrice(teamPriceEth ?? 0, 'ETH_TO_USD')
  const teamUsdPrice = displayedYearUsd(liveUsdPrice, priceUsdProp ?? null, FALLBACK_TEAM_YEAR_USD)

  // ===== State: Form & Profile =====
  // Stage 1: Native Team Profile & sign-in; Stage 2: Review & Checkout.
  const [stage, setStage] = useState<number>(1)
  const [lastStage, setLastStage] = useState<number>(1)
  const [teamImage, setTeamImage] = useState<File | undefined>()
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
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false)
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null)

  // ===== State: Checkout, Progress, Recovery & Welcome =====
  const [isLoadingMint, setIsLoadingMint] = useState<boolean>(false)
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(false)
  const [isLoadingGasEstimate, setIsLoadingGasEstimate] = useState<boolean>(false)
  const [estimatedGas, setEstimatedGas] = useState<bigint>(BigInt(0))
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
  const [metadataReady, setMetadataReady] = useState<boolean>(false)
  const [metadataTimedOut, setMetadataTimedOut] = useState<boolean>(false)

  // ===== State: Onramp =====
  const [onrampModalOpen, setOnrampModalOpen] = useState(false)
  const [onrampProvider, setOnrampProvider] = useState<OnrampProvider | undefined>()
  const [requiredEthAmount, setRequiredEthAmount] = useState(0)
  const resumedCardCheckoutRef = useRef(false)
  const mintInFlightRef = useRef(false)

  // ===== Refs =====
  const teamCheckoutTracked = useRef(false)
  const paidWithCardRef = useRef(false)
  const hasRestoredFormDataRef = useRef(false)
  const processingPendingProfileRef = useRef(false)
  const stageRef = useRef(stage)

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

  const { nativeBalanceWei, refetch: refetchNativeBalance, fetchFreshBalance } = useNativeBalance()

  // ===== Internal Helper Functions =====

  const pinHatMetadata = useCallback(async (name: string, description: string, role: string) => {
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
    const { cid } = await pinBlobOrFile(metadataBlob)
    return cid
  }, [])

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

  const finalizeSuccessfulMint = useCallback(
    (params: {
      tokenId: string
      txHash: string
      teamName: string
      description: string
      imageUri: string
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
      setWelcomeTeamName(params.teamName || 'Your Team')
      setWelcomeImageFile(teamImage ?? null)
      setWelcomeImageUrl(
        teamImage
          ? ipfsUriToGatewayUrl(params.imageUri) || DEFAULT_TEAM_IMAGE_PATH
          : DEFAULT_TEAM_IMAGE_PATH
      )
      setMetadataReady(false)
      setMetadataTimedOut(false)
      setMintComplete(true)
      setIsLoadingMint(false)
      setIsCheckingStatus(false)
      // Clear the completed wallet's form state immediately so a subsequent
      // wallet switch can never reuse its profile or private `formResponseId`.
      setTeamData(EMPTY_TEAM_DATA)
      setTeamEmail('')
      setTeamImage(undefined)
      setAgreedToCondition(false)
      setProfileSaveError(null)
      hasRestoredFormDataRef.current = false
      clearCache()
      clearTeamProfileDraftSession()
      if (address) {
        setCompletedMintAddress(address)
        writeCompletedTeamMint({
          address,
          tokenId: params.tokenId,
          txHash: params.txHash,
          teamName: params.teamName || 'Your Team',
          imageUri: params.imageUri || undefined,
          completedAt: Date.now(),
        })
      }
      fireCelebrationConfetti()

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
    [address, clearCache, teamImage]
  )

  // Poll Tableland metadata silently in the background once the welcome modal
  // opens so clicking "Go to your Team page" never hits a 404.
  useEffect(() => {
    if (!mintComplete || !mintedTokenId) return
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

  // ===== Profile Submission & Auth Handlers =====

  const finalizeNativeProfile = useCallback(async (input: TeamProfileInput) => {
    setIsSavingProfile(true)
    setProfileSaveError(null)
    try {
      const { teamData: savedTeamData, email } = await submitNativeTeamProfile(input)
      setTeamData(savedTeamData)
      setTeamEmail(email)
      clearTeamProfileDraftSession()
      setStage(2)
    } catch (err: any) {
      console.error('Failed to save team profile:', err)
      setProfileSaveError(
        err?.message || 'Could not save your team profile right now. Please try again.'
      )
    } finally {
      setIsSavingProfile(false)
    }
  }, [])

  const handleExternalLogin = useCallback(
    (draft: TeamProfileDraft) => {
      writeTeamProfileDraftToSession(draft)
      login()
    },
    [login]
  )

  // Auto-complete a pending Team profile draft once the user finishes Privy
  // email OTP, Google, or wallet sign-in.
  useEffect(() => {
    if (!isClientHydrated || !authenticated || processingPendingProfileRef.current) return

    const pendingDraft = readTeamProfileDraftFromSession()
    if (!pendingDraft?.pendingSubmit) return

    const resolvedEmail = pendingDraft.email || extractPrivyUserEmail(privyUser)
    const validated = validateTeamProfileInput({
      name: pendingDraft.name,
      email: resolvedEmail,
      description: pendingDraft.description,
      website: pendingDraft.website,
      twitter: pendingDraft.twitter,
      communications: pendingDraft.communications,
      view: pendingDraft.view,
    })

    if (validated.ok) {
      writeTeamProfileDraftToSession({
        ...pendingDraft,
        name: validated.name,
        email: validated.email,
        description: validated.description,
        website: validated.website,
        twitter: validated.twitter,
        communications: validated.communications,
        view: validated.view,
        pendingSubmit: false,
      })
      processingPendingProfileRef.current = true
      finalizeNativeProfile({
        name: validated.name,
        email: validated.email,
        description: validated.description,
        website: validated.website,
        twitter: validated.twitter,
        communications: validated.communications,
        view: validated.view,
      }).finally(() => {
        processingPendingProfileRef.current = false
      })
      return
    }

    writeTeamProfileDraftToSession({
      ...pendingDraft,
      email: resolvedEmail,
      pendingSubmit: false,
    })
  }, [isClientHydrated, authenticated, privyUser, finalizeNativeProfile])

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
        setTeamData((prev) => (prev.name ? prev : { ...prev, name: saved.teamName || '' }))
      }
      setStage((current) => Math.max(current, 2))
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
        setWelcomeImageUrl(ipfsUriToGatewayUrl(completed.imageUri) || DEFAULT_TEAM_IMAGE_PATH)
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
      if (!teamData.name) {
        setStage(1)
        setLastStage(1)
      }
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
    teamData.name,
  ])

  // ===== Event Handlers & Callbacks =====

  const serializeCacheData = useCallback(async () => {
    const serializedTeamImage = await serializeForStorage(teamImage)
    return {
      stage,
      teamData,
      teamEmail,
      teamImage: serializedTeamImage,
      agreedToCondition,
      selectedChainSlug: chainSlug,
    }
  }, [stage, teamData, teamEmail, teamImage, agreedToCondition, chainSlug, serializeForStorage])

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

      if (typeof restored.stage === 'number' && restored.stage >= 1) {
        setStage((current) => Math.max(current, restored.stage))
      } else if (hasProfile) {
        setStage((current) => (current < 2 ? 2 : current))
      }

      if (hasProfile) {
        setTeamData(formData.teamData)
      }
      if (typeof formData.teamEmail === 'string' && formData.teamEmail) {
        setTeamEmail(formData.teamEmail)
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
      const receipt: any = await waitForReceipt({
        client,
        chain: teamChain,
        transactionHash: unresolvedPayment.txHash as `0x${string}`,
      })

      if (receipt?.status === 'reverted') {
        clearUnresolvedTeamCheckoutPayment(address)
        setUnresolvedPayment(null)
        setActiveTxHash(undefined)
        setCheckoutSubstate(null)
        toast.error(
          'Your previous transaction reverted on-chain (your payment was not taken). You can try again.'
        )
        return
      }

      const tokenId = extractTokenIdFromReceipt(receipt)
      if (!tokenId) {
        const updated: UnresolvedTeamCheckoutPayment = {
          ...unresolvedPayment,
          errorMessage:
            'Receipt confirmed but Team token ID was not found. Please check your wallet or contact support.',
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
        receipt,
      })
    } catch (err: any) {
      const updated: UnresolvedTeamCheckoutPayment = {
        ...unresolvedPayment,
        errorMessage:
          err?.message ||
          'Still waiting for on-chain confirmation. Wait a moment and click "Check team status" again.',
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
  ])

  const callMint = useCallback(async () => {
    if (!account || !address) {
      return toast.error('Please sign in to continue.')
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
      setIsLoadingMint(true)
      setCheckoutSubstate('checking_balance')
      let mintReported = false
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
          toast.error(`Please switch your wallet to ${chainName} before continuing.`)
          return
        }

        const costWei = BigInt(costRaw as any)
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

        const [adminHatCid, managerHatCid, memberHatCid] = await Promise.all([
          pinHatMetadata(teamData.name, teamData.description, 'Admin'),
          pinHatMetadata(teamData.name, teamData.description, 'Manager'),
          pinHatMetadata(teamData.name, teamData.description, 'Member'),
        ])

        const imageToUse =
          teamImage ?? (await loadDefaultImageFile(DEFAULT_TEAM_IMAGE_PATH, 'team-default.png'))
        const renamedTeamImage = renameFile(imageToUse, `${teamData.name} Team Image`)
        const { cid: newImageIpfsHash } = await pinBlobOrFile(renamedTeamImage)

        if (!newImageIpfsHash) {
          trackMintError({ plan: 'team', error_type: 'network', step: 'ipfs' })
          setCheckoutSubstate(null)
          setIsLoadingMint(false)
          return toast.error('Image upload to IPFS failed. Please try again.')
        }
        uploadedImageUri = `ipfs://${newImageIpfsHash}`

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

        setCheckoutSubstate('confirming_payment')
        const sent = await sendTransaction({
          transaction,
          account,
        })

        submittedTxHash = sent.transactionHash
        setActiveTxHash(submittedTxHash)

        // Persist immediately once a tx hash exists so a reload or tab close
        // can never allow a double payment. Stay on `confirming_payment`
        // (`safeToLeave: false`) until `waitForReceipt` confirms on-chain.
        const pendingRecord: UnresolvedTeamCheckoutPayment = {
          kind: 'tx_submitted_unverified',
          address,
          txHash: submittedTxHash,
          chainId: teamChain.id,
          chainName,
          teamName: teamData.name,
          imageUri: uploadedImageUri,
          description: teamData.description,
          submittedAt: Date.now(),
        }
        writeUnresolvedTeamCheckoutPayment(pendingRecord)
        setUnresolvedPayment(pendingRecord)

        const receipt: any = await waitForReceipt({
          client,
          chain: teamChain,
          transactionHash: submittedTxHash as `0x${string}`,
        })

        if (receipt?.status === 'reverted') {
          clearUnresolvedTeamCheckoutPayment(address)
          setUnresolvedPayment(null)
          setActiveTxHash(undefined)
          setCheckoutSubstate(null)
          setIsLoadingMint(false)
          trackMintError({ plan: 'team', error_type: 'revert', step: 'confirm' })
          return toast.error('Transaction reverted on-chain. Please try again.')
        }

        setCheckoutSubstate('payment_confirmed')

        const tokenId = extractTokenIdFromReceipt(receipt)
        if (!tokenId) {
          trackMintError({ plan: 'team', error_type: 'unknown', step: 'confirm' })
          const updated: UnresolvedTeamCheckoutPayment = {
            ...pendingRecord,
            errorMessage:
              'Your transaction confirmed, but we could not read the Team ID yet. Click "Check team status" below.',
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
          txHash: submittedTxHash,
          teamName: teamData.name,
          description: teamData.description,
          imageUri: uploadedImageUri,
          costWei,
          receipt,
        })
      } catch (err: any) {
        console.error(err)
        if (!mintReported) {
          trackMintError({ plan: 'team', error_type: classifyMintError(err), step: 'mint' })
        }

        if (submittedTxHash) {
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
            description: teamData.description,
            errorMessage: err?.message || 'Confirmation timed out while waiting on RPC.',
            submittedAt: Date.now(),
          }
          writeUnresolvedTeamCheckoutPayment(recoveryRecord)
          setUnresolvedPayment(recoveryRecord)
          setCheckoutSubstate('recovery_unverified_tx')
        } else {
          setCheckoutSubstate(null)
          const errorType = classifyMintError(err)
          if (errorType === 'user_rejected') {
            toast.error('Transaction cancelled in wallet.')
          } else {
            toast.error(err?.message || 'Could not create your Team. Please try again.')
          }
        }
        setIsLoadingMint(false)
      }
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
    if (!account || !address || !teamData.name) return

    setIsLoadingGasEstimate(true)

    try {
      const costRaw: any = await readContract({
        contract: teamContract,
        method: 'getRenewalPrice' as string,
        params: [address, ONE_YEAR_SECONDS],
      })
      const costWei = BigInt(costRaw)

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
            name: escapeSingleQuotes(teamData.name),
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

      const gasWithBuffer = applyGasBuffer(gasEstimate, 130)
      setEstimatedGas(gasWithBuffer)
      setIsLoadingGasEstimate(false)
    } catch (error) {
      console.error('Error estimating gas:', error instanceof Error ? error.message : error)
      const fallbackGas = BigInt(350000)
      const bufferedFallback = applyGasBuffer(fallbackGas, 150)
      setEstimatedGas(bufferedFallback)
      setIsLoadingGasEstimate(false)
    }
  }, [
    account,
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
    if (stage > lastStage) {
      setLastStage(stage)
    }
  }, [stage, lastStage])

  useEffect(() => {
    if (!isClientHydrated || restoredStage <= 1) return
    setStage((current) => Math.max(current, restoredStage))
  }, [isClientHydrated, restoredStage])

  useEffect(() => {
    stageRef.current = stage
  }, [stage])

  useEffect(() => {
    if (stage === 2 && address && teamData.name && !mintComplete) {
      estimateMintGas()
    }
  }, [stage, address, teamData.name, mintComplete, estimateMintGas])

  useEffect(() => {
    if (stage === 2 && agreedToCondition && address && !mintComplete) {
      const performCache = async () => {
        const cacheData = await serializeCacheData()
        setCache(cacheData, stage)
      }
      performCache()
    }
  }, [agreedToCondition, stage, address, mintComplete, serializeCacheData, setCache])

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
    refetchNativeBalance: async () => {
      await refetchNativeBalance()
    },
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
    setStage,
    setSelectedWallet,
    waitForReady: () => {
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

  const initialProfileValues = useMemo<Partial<TeamProfileDraft>>(
    () => ({
      name: teamData.name,
      email: teamEmail,
      description: teamData.description,
      website: teamData.website,
      twitter: teamData.twitter,
      communications: teamData.communications,
      view: (teamData.view === 'private' ? 'private' : 'public') as TeamVisibility,
    }),
    [teamData, teamEmail]
  )

  // ===== JSX Render =====

  return (
    <Container>
      <div id="create-team-image-container">
        <ContentLayout
          isProfile
          mode="compact"
          header="Create a Team"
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
                currStep={Math.max(0, stage - 1)}
                lastStep={Math.max(0, lastStage - 1)}
                setStep={(value) => {
                  if (repaymentBlocked) return
                  const next = typeof value === 'function' ? value(stage - 1) : value
                  setStage(next + 1)
                }}
              />
              <button
                onClick={() => setSelectedTier(null)}
                className="ml-4 p-2 rounded-xl hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close"
              >
                <XMarkIcon width={28} height={28} className="text-slate-400" />
              </button>
            </div>

            {/* Card container */}
            <div className="bg-gradient-to-b from-slate-800/40 to-slate-900/60 backdrop-blur-md border border-white/[0.08] rounded-2xl p-5 sm:p-8">
              {/* Stage 1: Native Team Profile & inline sign-in */}
              {stage === 1 && (
                <TeamProfileStep
                  initialValues={initialProfileValues}
                  authenticated={authenticated}
                  isGuest={isGuest}
                  privyUser={privyUser}
                  isSavingProfile={isSavingProfile}
                  saveError={profileSaveError}
                  priceEth={teamPriceEth}
                  priceUsd={teamUsdPrice}
                  onClearSaveError={() => setProfileSaveError(null)}
                  onCompleteAuthenticated={finalizeNativeProfile}
                  onOpenExternalLogin={handleExternalLogin}
                />
              )}

              {/* Stage 2: Review & Checkout */}
              {stage === 2 && (
                <div className="animate-fadeIn flex flex-col gap-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-2xl font-heading font-semibold text-white mb-1">
                        Review &amp; Checkout
                      </h2>
                      <p className="text-slate-400 text-sm">
                        Review your team details before issuing your passport and Safe treasury on{' '}
                        {chainName}.
                      </p>
                    </div>
                    {!repaymentBlocked && (
                      <button
                        type="button"
                        onClick={() => setStage(1)}
                        className="text-xs sm:text-sm text-indigo-300 hover:text-indigo-200 transition-colors"
                      >
                        ← Edit profile
                      </button>
                    )}
                  </div>

                  {/* Team Flag preview — zero-wait checkout; logo can be customized on welcome screen */}
                  <div className="flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-white/[0.08] bg-slate-900/40 p-4">
                    <div className="relative w-24 h-24 shrink-0 rounded-xl border border-white/[0.08] bg-slate-900/60 overflow-hidden">
                      <Image
                        src={teamImagePreviewUrl ?? DEFAULT_TEAM_IMAGE_PATH}
                        alt="team-image"
                        fill
                        style={{ objectFit: 'cover' }}
                        className="rounded-xl"
                      />
                    </div>
                    <div className="text-center sm:text-left">
                      <p className="text-sm font-medium text-white">
                        {teamData.name || 'Your Team'} Flag
                      </p>
                      <p className="text-slate-400 text-xs mt-1 leading-relaxed">
                        {teamImage
                          ? 'Using your selected Team logo. You can change it anytime.'
                          : 'Starts with the default MoonDAO Team Flag so checkout is instant — you can upload and customize your Team logo right after creation.'}
                      </p>
                    </div>
                  </div>

                  <DataOverview
                    data={teamData}
                    title="Team Overview"
                    excludeKeys={['formResponseId']}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                      <h3 className="font-heading font-semibold text-base mb-2 text-white">
                        Safe Multisig Treasury
                      </h3>
                      <p className="text-slate-400 text-sm leading-relaxed">
                        A self-custodied multisignature treasury secures your organization&apos;s
                        assets. Your wallet plus two MoonDAO stewards start as co-signers so we can
                        help you get set up. You can update signers anytime in your Team portal.
                      </p>
                    </div>
                    <div className="bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                      <h3 className="font-heading font-semibold text-base mb-2 text-white">
                        Manager &amp; Roles
                      </h3>
                      <p className="text-slate-400 text-sm leading-relaxed">
                        Your connected wallet acts as the initial Team Manager. Add managers or
                        members anytime from your Team Management Portal.
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-800/30 border border-white/[0.06] rounded-2xl p-5">
                    <h3 className="font-heading font-semibold text-base mb-3 text-white">
                      Team passport
                    </h3>
                    <SignupPrice kind="team" priceEth={teamPriceEth} priceUsd={teamUsdPrice} />
                    <p className="mt-3 text-slate-400 text-sm leading-relaxed">
                      Team passports are issued on {chainName}. Open to any team — no application
                      required.
                    </p>
                  </div>

                  {!repaymentBlocked && (
                    <TermsCheckbox checked={agreedToCondition} onChange={setAgreedToCondition} />
                  )}

                  {progressView && (
                    <TeamCheckoutProgress
                      view={progressView}
                      onCheckStatus={handleCheckTeamStatus}
                      isBusy={isCheckingStatus}
                    />
                  )}

                  {!repaymentBlocked && (
                    <PrivyWeb3Button
                      id="team-checkout-button"
                      label={isLoadingMint ? 'Creating Team...' : 'Create Team'}
                      loadingLabel={progressView?.headline}
                      className="w-full py-3 gradient-2 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 rounded-2xl font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                      requiredChain={teamChain}
                      actionDisabled={
                        !agreedToCondition ||
                        isLoadingMint ||
                        isLoadingGasEstimate ||
                        repaymentBlocked
                      }
                      action={callMint}
                    />
                  )}
                </div>
              )}
            </div>

            {process.env.NEXT_PUBLIC_ENV === 'dev' && (
              <div className="flex justify-center gap-4 mt-4">
                <button
                  id="team-back-button"
                  className="text-xs text-slate-500 hover:text-white transition-colors"
                  onClick={() => setStage(Math.max(1, stage - 1))}
                >
                  ← BACK
                </button>
                <button
                  id="team-next-button"
                  className="text-xs text-slate-500 hover:text-white transition-colors"
                  onClick={() => setStage(Math.min(2, stage + 1))}
                >
                  NEXT →
                </button>
              </div>
            )}
          </div>
        </ContentLayout>
      </div>

      {/* Post-mint welcome & inline Team Logo customizer */}
      {mintComplete && mintedTokenId && (
        <TeamWelcomeModal
          teamName={welcomeTeamName || teamData.name}
          tokenId={mintedTokenId}
          teamChain={teamChain}
          initialImageUrl={welcomeObjectUrl || welcomeImageUrl}
          metadataReady={metadataReady}
          metadataTimedOut={metadataTimedOut}
          onGoToTeamPage={() => {
            clearCompletedTeamMint(completedMintAddress)
            clearCompletedTeamMint(address)
            router.push(`/team/${mintedTokenId}`)
          }}
          onGoToNetwork={() => {
            clearCompletedTeamMint(completedMintAddress)
            clearCompletedTeamMint(address)
            router.push('/network')
          }}
        />
      )}

      {/* Fund Onramp Modal */}
      {address && (
        <FundOnrampModal
          enabled={onrampModalOpen}
          setEnabled={setOnrampModalOpen}
          address={address}
          selectedChain={teamChain}
          ethAmount={requiredEthAmount}
          isWaitingForGasEstimate={isLoadingGasEstimate}
          context="team"
          defaultProvider={onrampProvider}
          agreed={agreedToCondition}
          selectedWallet={selectedWallet}
          onExit={() => {
            setIsLoadingMint(false)
          }}
          onBeforeNavigate={async () => {
            const currentStage = stageRef.current
            const cacheData = await serializeCacheData()
            setCache(cacheData, currentStage)
          }}
          onMoonPayBeforeOpen={async () => {
            const currentStage = stageRef.current
            const cacheData = await serializeCacheData()
            setCache(cacheData, currentStage)
          }}
          checkBalanceSufficient={checkBalanceSufficient}
          refetchBalance={async () => {
            await refetchNativeBalance()
          }}
          onBalanceSufficient={() => {
            setOnrampModalOpen(false)
            callMint()
          }}
        />
      )}
    </Container>
  )
}
