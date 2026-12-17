import { XMarkIcon } from '@heroicons/react/20/solid'
import { getAccessToken, useWallets } from '@privy-io/react-auth'
import confetti from 'canvas-confetti'
import { formatUnits } from 'ethers/lib/utils'
import MISSION_CROSS_CHAIN_PAY_ABI from 'const/abis/CrossChainPay.json'
import JBV5MultiTerminal from 'const/abis/JBV5MultiTerminal.json'
import {
  DEFAULT_CHAIN_V5,
  MISSION_CROSS_CHAIN_PAY_ADDRESS,
  LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID,
  JB_NATIVE_TOKEN_ADDRESS,
  DEPLOYED_ORIGIN,
  LAYERZERO_MAX_CONTRIBUTION_ETH,
  LAYERZERO_MAX_ETH,
  OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL,
} from 'const/config'
import { JBRuleset } from 'juice-sdk-core'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { flushSync } from 'react-dom'
import React, {
  useMemo,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from 'react'
import toast from 'react-hot-toast'
import {
  prepareContractCall,
  sendTransaction,
  ZERO_ADDRESS,
  readContract,
  waitForReceipt,
} from 'thirdweb'
import {
  useActiveAccount,
  useActiveWallet,
  useActiveWalletChain,
} from 'thirdweb/react'
import { useCitizen } from '@/lib/citizen/useCitizen'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { useOnrampAutoTransaction } from '@/lib/coinbase/useOnrampAutoTransaction'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { calculateTokensFromPayment } from '@/lib/juicebox/tokenCalculations'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { isValidContributorEmail } from '@/lib/contribution/validateContributorEmail'
import { formatContributionOutput } from '@/lib/mission'
import { hasPositiveContributionUsd } from '@/lib/mission/contributionAmount'
import { sendContributionNotification } from '@/lib/mission/sendContributionNotification'
import { waitForCrossChainPayReceipt } from '@/lib/mission/waitForCrossChainPayReceipt'
import { fetchNativeBalanceWei } from '@/lib/mission/contributeModalDefaultChain'
import { computeContributionMaxUsd } from '@/lib/mission/computeContributionMaxUsd'
import { formatEthFiveSigFigs } from '@/lib/mission/formatEthFiveSigFigs'
import type { FundingChainBalanceEntry } from '@/lib/mission/useMissionDefaultFundingChain'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import type { Chain } from '@/lib/rpc/chains'
import { arbitrum, ethereum, sepolia, optimismSepolia } from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import {
  classifyMintError,
  trackMintError,
  trackMissionContribution,
} from '@/lib/analytics/ga4'
import StandardButton from '@/components/layout/StandardButton'
import Modal from '@/components/layout/Modal'
import Tooltip from '@/components/layout/Tooltip'
import NetworkSelector from '@/components/thirdweb/NetworkSelector'
import { FundOnramp } from '../onramp/FundOnramp'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import ProgressBar from '../layout/ProgressBar'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { MissionContributeAutoTriggeringView } from './MissionContributeAutoTriggeringView'
import { MissionContributeModalHeader } from './MissionContributeModalHeader'
import { MissionContributeStatusNotices } from './MissionContributeStatusNotices'
import MissionFundingChainBanner from './MissionFundingChainBanner'
import MissionRefundNotice from './MissionRefundNotice'
import MissionTokenNotice from './MissionTokenNotice'
import { PaymentBreakdown } from './PaymentBreakdown'

type MissionContributeModalProps = {
  mission: any
  refundPeriod?: number
  token: any
  modalEnabled: boolean
  setModalEnabled: (enabled: boolean) => void
  primaryTerminalAddress: string
  jbControllerContract?: any
  forwardClient?: any
  refreshTotalFunding?: () => void
  ruleset: JBRuleset
  usdInput: string
  setUsdInput: (usdInput: string) => void
  /** From mission page funding compare; when modal opens, app chain follows richest funding chain. */
  fundingChainCompareEnabled?: boolean
  fundingBannerEnabled?: boolean
  fundingPickReady?: boolean
  recommendedFundingChain?: Chain | null
  fundingChainBalances?: FundingChainBalanceEntry[] | null
  /**
   * Set to true immediately before opening the modal when the user chose to keep the current app
   * network (e.g. “stay on Arbitrum”) instead of switching to the richest funding chain.
   */
  stayOnSelectedAppChainRef?: React.MutableRefObject<boolean>
  /** Smaller type, for surfaces where the launchpad amount scale dwarfs the page. */
  compact?: boolean
  /**
   * Chain the Juicebox terminal was read from. When set, payment stays on that
   * chain. A production build otherwise only offers Arbitrum and Ethereum, and
   * a Sepolia prize was being told to pay on Arbitrum.
   */
  paymentChain?: Chain
  /** Prize creator IDs are not public Launchpad page IDs. */
  prize?: { title?: string; path: string }
}

export default function MissionContributeModal({
  mission,
  refundPeriod,
  token,
  modalEnabled,
  setModalEnabled,
  primaryTerminalAddress,
  forwardClient,
  refreshTotalFunding,
  ruleset,
  usdInput,
  setUsdInput,
  fundingChainCompareEnabled = false,
  fundingBannerEnabled = false,
  fundingPickReady = false,
  recommendedFundingChain = null,
  fundingChainBalances = null,
  stayOnSelectedAppChainRef,
  compact = false,
  paymentChain,
  prize,
}: MissionContributeModalProps) {
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()
  const defaultChainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const isCitizen = useCitizen(DEFAULT_CHAIN_V5)
  const router = useRouter()
  const isTestnet = process.env.NEXT_PUBLIC_CHAIN !== 'mainnet'
  // Arbitrum + Ethereum are the supported funding chains. Arbitrum is the
  // default and the same-chain path (cheap, no bridge). Ethereum is kept so
  // the many contributors who already hold mainnet ETH can pay from there via
  // the LayerZero cross-chain path. Base was removed earlier (users without
  // ETH on Base were bouncing).
  const chains = useMemo(() => {
    if (paymentChain) return [paymentChain]
    return isTestnet ? [sepolia, optimismSepolia] : [arbitrum, ethereum]
  }, [isTestnet, paymentChain])
  const chainSlugs = chains.map((chain) => getChainSlug(chain))

  const isOverviewMission = !prize && String(mission?.id) === '4'
  const contributionContext = prize
    ? `prize:${paymentChain?.id}:${mission.projectId}`
    : mission?.id?.toString() || 'mission'

  /** User picked a network in this modal; stop auto-reverting context to the richest funding chain. */
  const [userChosePayChainInModal, setUserChosePayChainInModal] = useState(false)

  const [fundingChainBannerDismissed, setFundingChainBannerDismissed] = useState(false)
  const [payChainWalletNoticeDismissed, setPayChainWalletNoticeDismissed] = useState(false)
  const prevModalEnabledRef = useRef(false)
  useEffect(() => {
    if (modalEnabled && !prevModalEnabledRef.current) {
      setFundingChainBannerDismissed(false)
      setPayChainWalletNoticeDismissed(false)
    }
    prevModalEnabledRef.current = modalEnabled
  }, [modalEnabled])

  /**
   * Recommended funding chain for initial sync / display when context lags behind RPC pick.
   * After the user changes network in the modal, `selectedChain` and `payChain` follow that choice.
   */
  const fundingDisplayChain = useMemo(() => {
    if (!modalEnabled || !recommendedFundingChain) return null
    return chains.find((c) => c.id === recommendedFundingChain.id) ?? recommendedFundingChain
  }, [modalEnabled, recommendedFundingChain, chains])

  const payChain = useMemo(() => {
    if (!modalEnabled) return selectedChain
    if (userChosePayChainInModal) return selectedChain
    if (stayOnSelectedAppChainRef?.current) return selectedChain
    return fundingDisplayChain ?? selectedChain
  }, [
    modalEnabled,
    userChosePayChainInModal,
    fundingDisplayChain,
    selectedChain,
    stayOnSelectedAppChainRef,
  ])

  /**
   * Stable `Chain` reference for RPC hooks (avoids refetch when context swaps object identity).
   * Clamped to the supported funding chains: if the app-wide selection is on an unsupported
   * network (e.g. Ethereum picked in the header selector), payment still runs on the
   * mission chain rather than silently re-enabling the cross-chain path.
   */
  const payChainStable = useMemo(
    () => chains.find((c) => c.id === payChain.id) ?? chains[0],
    [chains, payChain]
  )

  const chainSlug = getChainSlug(payChainStable)

  // A pinned payment chain settles on that chain's Juicebox terminal. Comparing
  // it with the app default (Arbitrum) used to treat a Sepolia prize as a
  // LayerZero transfer, and that map has no route for Sepolia.
  const isCrossChainPay = paymentChain == null && chainSlug !== defaultChainSlug

  /**
   * The chain card / Apple-Pay funding is delivered to. The Coinbase onramp can
   * only reliably deliver ETH to the default chain (Arbitrum), and the mission
   * settles there, so the entire onramp round-trip is pinned here. Pinning
   * delivery + contribution to one chain is what stops the money and the
   * contribution from landing on different chains (the cause of the
   * "likely to fail" tx that then hung forever waiting for a receipt on the
   * wrong chain).
   */
  const onrampFundingChain = useMemo(
    () => chains.find((c) => c.id === DEFAULT_CHAIN_V5.id) ?? chains[0],
    [chains]
  )

  /**
   * One-shot / recommended updates only — not on every `selectedChain` change, so explicit
   * NetworkSelector picks are not overwritten.
   */
  const syncContextToRecommendedFunding = useCallback(() => {
    if (process.env.NEXT_PUBLIC_TEST_ENV === 'true') return
    if (!modalEnabled || !recommendedFundingChain) return
    if (userChosePayChainInModal) return
    const target =
      chains.find((c) => c.id === recommendedFundingChain.id) ?? recommendedFundingChain
    setSelectedChain((prev) => (prev.id === target.id ? prev : target))
  }, [
    modalEnabled,
    recommendedFundingChain,
    chains,
    setSelectedChain,
    userChosePayChainInModal,
  ])

  useLayoutEffect(() => {
    if (!modalEnabled) {
      setUserChosePayChainInModal(false)
      return
    }
    if (paymentChain) {
      setSelectedChain((prev) => (prev.id === paymentChain.id ? prev : paymentChain))
      return
    }
    if (stayOnSelectedAppChainRef?.current) {
      stayOnSelectedAppChainRef.current = false
      setUserChosePayChainInModal(true)
      return
    }
    syncContextToRecommendedFunding()
  }, [modalEnabled, paymentChain, setSelectedChain, stayOnSelectedAppChainRef, syncContextToRecommendedFunding])

  const contributionTermsCheckboxLabel = useMemo(
    () => (
      <p className="text-sm text-gray-300 leading-relaxed">
        {`I acknowledge that any token issued from this contribution is not a security, carries no profit expectation, and I accept all `}
        <Link
          href="/docs/Launchpad/Launchpad-Disclaimer"
          className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          risks
        </Link>
        {` associated with participation in the MoonDAO Launchpad.`}
        {isOverviewMission ? (
          <>
            {` I have read and agree to the `}
            <Link
              href={OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL}
              className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
              target="_blank"
              rel="noopener noreferrer"
            >
              Overview Flight Terms and Conditions
            </Link>
            {`.`}
          </>
        ) : null}
      </p>
    ),
    [isOverviewMission]
  )

  const newsletterCheckboxLabel = useMemo(
    () => (
      <p className="text-sm text-gray-300 leading-relaxed">
        Add me to the MoonDAO newsletter. You can unsubscribe anytime.
      </p>
    ),
    []
  )

  const account = useActiveAccount()
  // The wallet thirdweb will actually SIGN with. We must switch/verify the
  // chain on *this* wallet (not `wallets[selectedWallet]`, which can be a
  // different connector) before sending, otherwise the signing wallet can stay
  // on the wrong network and the tx fails with "underlying network changed".
  const activeWallet = useActiveWallet()
  const activeWalletChain = useActiveWalletChain()
  // In test mode (Cypress), use mock address from window if available
  const mockAddress = typeof window !== 'undefined' && (window as any).__CYPRESS_MOCK_ADDRESS__
  const address = account?.address || mockAddress

  const [input, setInput] = useState('')
  const [output, setOutput] = useState(0)
  const [message, setMessage] = useState(() => {
    const urlMessage = router?.query?.message
    return typeof urlMessage === 'string' ? decodeURIComponent(urlMessage) : ''
  })
  const [estimatedGas, setEstimatedGas] = useState<bigint>(BigInt(0))
  const [isLoadingGasEstimate, setIsLoadingGasEstimate] = useState(false)
  const [crossChainQuote, setCrossChainQuote] = useState<bigint>(BigInt(0))
  const [contributeButtonPhase, setContributeButtonPhase] = useState<
    'idle' | 'wallet' | 'confirm'
  >('idle')
  const gasEstimateSeqRef = useRef(0)
  const gasEstimateDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** When set, we already finished estimating for this key — do not re-run RPC quote/gas for peripheral updates. */
  const lastSuccessfulEstimateKeyRef = useRef<string | null>(null)

  const { data: ethUsdPrice, isLoading: isLoadingEthUsdPrice } = useETHPrice(1, 'ETH_TO_USD')

  const [coinbaseEthReceive, setCoinbaseEthReceive] = useState<number | null>(null)
  const [coinbasePaymentSubtotal, setCoinbasePaymentSubtotal] = useState<number>()
  const [coinbasePaymentTotal, setCoinbasePaymentTotal] = useState<number>()
  const [coinbaseTotalFees, setCoinbaseTotalFees] = useState<number>()
  const [coinbaseEthInsufficient, setCoinbaseEthInsufficient] = useState<boolean>(false)

  const {
    generateJWT: generateOnrampJWT,
    clearJWT: clearOnrampJWT,
    getStoredJWT,
    verifyJWT: verifyOnrampJWT,
    isVerifying: isVerifyingJWT,
    error: jwtError,
  } = useOnrampJWT()

  const [showBackPrompt, setShowBackPrompt] = useState(false)
  const [contributorEmail, setContributorEmail] = useState('')
  const [newsletterOptIn, setNewsletterOptIn] = useState(false)
  const [agreedToCondition, setAgreedToCondition] = useState(() => {
    return router?.query?.agreed === 'true'
  })
  const [isAutoTriggering, setIsAutoTriggering] = useState(() => {
    if (typeof window === 'undefined') return false
    const storedJWT = getStoredJWT()
    const isPostOnramp = router?.query?.onrampSuccess === 'true'
    return !!storedJWT || isPostOnramp
  })
  const [jwtVerificationError, setJwtVerificationError] = useState<string | null>(null)
  const [transactionRejected, setTransactionRejected] = useState(false)
  // True while the automatic post-onramp flow is driving buyMissionToken. That
  // flow retries on transient failures right after the reload, so we suppress
  // the generic failure toast in that window (the modal already shows a
  // "Transaction Rejected" notice) to avoid a false "failed" flash immediately
  // before the retry succeeds.
  const autoContributionInFlightRef = useRef(false)

  const primaryTerminalContract = useContract({
    address: primaryTerminalAddress,
    chain: paymentChain ?? DEFAULT_CHAIN_V5,
    abi: JBV5MultiTerminal.abi as any,
    forwardClient,
  })

  const crossChainPayContract = useContract({
    address: MISSION_CROSS_CHAIN_PAY_ADDRESS,
    chain: payChainStable,
    abi: MISSION_CROSS_CHAIN_PAY_ABI.abi as any,
    forwardClient,
  })

  const {
    nativeBalanceWei,
    walletChain: nativeBalanceChain,
    refetch: refetchNativeBalance,
  } = useNativeBalance()
  const walletOnPayChain = useMemo(
    () => nativeBalanceChain != null && nativeBalanceChain.id === payChainStable.id,
    [nativeBalanceChain, payChainStable.id]
  )

  /** Balance on `payChain` (funding network). RPC when wallet is elsewhere. */
  const [rpcFundingChainWei, setRpcFundingChainWei] = useState<bigint | null>(null)
  const [isLoadingRpcFundingBalance, setIsLoadingRpcFundingBalance] = useState(false)
  /** True while an in-app card / Apple Pay purchase is settling. We poll the
   *  balance in place (no reload) and automatically submit the contribution the
   *  moment the funds land. */
  const [awaitingOnrampFunds, setAwaitingOnrampFunds] = useState(false)
  const inAppAutoContributeRef = useRef(false)
  const buyMissionTokenRef = useRef<(() => Promise<unknown>) | null>(null)

  useEffect(() => {
    if (!modalEnabled || !address) {
      setRpcFundingChainWei(null)
      setIsLoadingRpcFundingBalance(false)
      return
    }
    if (walletOnPayChain) {
      setRpcFundingChainWei(null)
      setIsLoadingRpcFundingBalance(false)
      return
    }
    let cancelled = false
    setIsLoadingRpcFundingBalance(true)
    setRpcFundingChainWei(null)
    fetchNativeBalanceWei(payChainStable, address).then((wei) => {
      if (cancelled) return
      setRpcFundingChainWei(wei)
      setIsLoadingRpcFundingBalance(false)
    })
    return () => {
      cancelled = true
    }
  }, [modalEnabled, address, payChainStable, walletOnPayChain])

  /** Native balance on `payChain` (wei). Exact on-chain value — use for comparisons, not `Number(wei)`. */
  const fundingBalanceWei = useMemo(() => {
    if (!address) return null
    if (walletOnPayChain) {
      return nativeBalanceWei === undefined ? null : nativeBalanceWei
    }
    if (isLoadingRpcFundingBalance) return null
    return rpcFundingChainWei
  }, [
    address,
    walletOnPayChain,
    nativeBalanceWei,
    isLoadingRpcFundingBalance,
    rpcFundingChainWei,
  ])

  const fundingBalanceResolved = useMemo(() => {
    if (!address) return false
    if (walletOnPayChain) {
      return nativeBalanceWei !== undefined
    }
    return !isLoadingRpcFundingBalance && rpcFundingChainWei !== null
  }, [
    address,
    walletOnPayChain,
    nativeBalanceWei,
    isLoadingRpcFundingBalance,
    rpcFundingChainWei,
  ])

  /** Same idea as the balance-line hint: `useNativeBalance` wallet chain vs payment chain. */
  const showPayChainWalletMismatch = useMemo(
    () =>
      process.env.NEXT_PUBLIC_TEST_ENV !== 'true' &&
      !!address &&
      fundingBalanceResolved &&
      !walletOnPayChain &&
      chains.some((c) => c.id === payChainStable.id),
    [address, fundingBalanceResolved, walletOnPayChain, chains, payChainStable.id]
  )

  /** Live chain id of the wallet thirdweb signs with (falls back to the hook). */
  const getActiveWalletChainId = useCallback((): number | undefined => {
    try {
      return activeWallet?.getChain?.()?.id ?? activeWalletChain?.id
    } catch {
      return activeWalletChain?.id
    }
  }, [activeWallet, activeWalletChain])

  const switchWalletToPayChain = useCallback(async (): Promise<boolean> => {
    const target = chains.find((c) => c.id === payChainStable.id) ?? payChainStable

    // Already there — nothing to do.
    if (getActiveWalletChainId() === target.id) return true

    // Switch the *active* (signing) wallet when available; otherwise fall back
    // to the Privy-selected wallet. Switching the active wallet guarantees the
    // network change applies to the connector that will sign the contribution.
    const runSwitch = async (): Promise<void> => {
      if (activeWallet && typeof activeWallet.switchChain === 'function') {
        await activeWallet.switchChain(target)
        return
      }
      const wallet = wallets?.[selectedWallet]
      if (!wallet || typeof wallet.switchChain !== 'function') {
        throw new Error('No switchable wallet available')
      }
      await wallet.switchChain(target.id)
    }

    try {
      await runSwitch()
    } catch (err: any) {
      if (err?.code === 4902 || err?.message?.includes('Unrecognized chain')) {
        const ok = await addNetworkToWallet(target)
        if (!ok) return false
        try {
          await runSwitch()
        } catch {
          return false
        }
      } else if (err?.code === 4001) {
        // User rejected the network switch.
        return false
      } else {
        toast.error('Failed to switch network. Please try again.', {
          style: toastStyle,
        })
        return false
      }
    }

    // Injected wallets (e.g. MetaMask) report the switch asynchronously.
    // Confirm the signing wallet actually landed on the pay chain before we
    // build/send the tx — sending too early throws "underlying network changed".
    for (let i = 0; i < 20; i++) {
      if (getActiveWalletChainId() === target.id) return true
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
    return getActiveWalletChainId() === target.id
  }, [
    chains,
    payChainStable,
    wallets,
    selectedWallet,
    activeWallet,
    getActiveWalletChainId,
  ])

  const { effectiveGasPrice, maxFeePerGas, maxPriorityFeePerGas } =
    useGasPrice(payChainStable)

  // Check if LayerZero quote exceeds the protocol limit
  const layerZeroLimitExceeded = useMemo(() => {
    const isCrossChain = isCrossChainPay
    if (!isCrossChain) return false

    if (chainSlug !== 'ethereum' && chainSlug !== 'base') return false

    if (crossChainQuote === BigInt(0)) return false

    const LAYERZERO_MAX_WEI = BigInt(Math.floor(LAYERZERO_MAX_ETH * 1e18))
    return crossChainQuote > LAYERZERO_MAX_WEI
  }, [isCrossChainPay, chainSlug, defaultChainSlug, crossChainQuote])

  // Calculate ETH amount from USD for display
  const calculateEthAmount = useCallback(() => {
    const numericValue = usdInput.replace(/,/g, '')

    if (!hasPositiveContributionUsd(usdInput) || isNaN(Number(numericValue))) {
      return ''
    }
    if (isLoadingEthUsdPrice || !ethUsdPrice) {
      return ''
    }
    const eth = Number(numericValue) / ethUsdPrice
    return formatEthFiveSigFigs(eth)
  }, [usdInput, ethUsdPrice, isLoadingEthUsdPrice])

  /**
   * ETH sent for the contribution / token quote. Uses the same USD÷price as the UI, not the
   * `input` string (which is rounded to 6 decimals and can disagree with "You contribute").
   */
  const paymentEthAmount = useMemo(() => {
    const clean = usdInput ? usdInput.replace(/,/g, '') : ''
    const usd = parseFloat(clean)
    if (ethUsdPrice && usdInput && Number.isFinite(usd) && usd > 0) {
      return usd / ethUsdPrice
    }
    const fromInput = parseFloat(input) || 0
    return Number.isFinite(fromInput) && fromInput > 0 ? fromInput : 0
  }, [usdInput, ethUsdPrice, input])

  // Format input with commas in real-time
  const formatInputWithCommas = useCallback((value: string) => {
    if (!value) return ''
    const numericValue = value.replace(/,/g, '')

    if (numericValue.endsWith('.')) {
      const integerPart = numericValue.slice(0, -1)
      const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${formattedInteger}.`
    }

    const parts = numericValue.split('.')
    const integerPart = parts[0]
    const decimalPart = parts[1] || ''

    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

    return decimalPart ? `${formattedInteger}.${decimalPart}` : formattedInteger
  }, [])

  // Format token amount with commas
  const formatTokenAmount = useCallback((value: number, decimals: number = 2) => {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  }, [])

  // Format number with commas for display
  const formatWithCommas = useCallback((value: string) => {
    if (!value) return ''
    const numericValue = value.replace(/,/g, '')
    const num = parseFloat(numericValue)
    if (isNaN(num)) return value
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  }, [])

  const formattedUsdInput = formatWithCommas(usdInput as string)

  // When USD input changes, update ETH input
  const handleUsdInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      let inputValue = e.target.value

      inputValue = inputValue.replace(/[^0-9.,]/g, '')

      const numericValue = inputValue.replace(/,/g, '')

      const decimalParts = numericValue.split('.')
      if (decimalParts.length > 2) {
        inputValue = decimalParts[0] + '.' + decimalParts.slice(1).join('')
      } else if (decimalParts.length === 2 && decimalParts[1].length > 2) {
        inputValue = decimalParts[0] + '.' + decimalParts[1].substring(0, 2)
      }

      const finalNumericValue = inputValue.replace(/,/g, '')
      const parts = finalNumericValue.split('.')
      if (parts[0].length > 7) return

      const formattedValue = formatInputWithCommas(inputValue)
      setUsdInput(formattedValue)

      if (formattedValue === '') {
        setInput('0')
        return
      }
    },
    [setInput, formatInputWithCommas, setUsdInput]
  )

  // Calculate gas cost in ETH and USD
  // Note: estimatedGas already includes buffers (130-180%), so we use effectiveGasPrice
  // which is baseFee + priorityFee (no additional buffer) to match wallet displays
  const gasCostDisplay = useMemo(() => {
    if (
      !estimatedGas ||
      estimatedGas === BigInt(0) ||
      !effectiveGasPrice ||
      effectiveGasPrice === BigInt(0)
    ) {
      return { eth: '0.0000', usd: '0.00' }
    }

    const gasCostWei = estimatedGas * effectiveGasPrice
    const gasCostEth = Number(gasCostWei) / 1e18

    const gasCostUsd = ethUsdPrice ? gasCostEth * ethUsdPrice : 0

    let formattedGasCostEth
    if (gasCostEth >= 0.01) {
      formattedGasCostEth = gasCostEth.toFixed(4)
    } else if (gasCostEth >= 0.0001) {
      formattedGasCostEth = gasCostEth.toFixed(6)
    } else {
      formattedGasCostEth = gasCostEth.toFixed(8)
    }

    return {
      eth: formattedGasCostEth,
      usd: gasCostUsd.toFixed(2),
    }
  }, [estimatedGas, effectiveGasPrice, ethUsdPrice])

  // Helper function to safely convert a number to wei (BigInt)
  const toWei = useCallback((value: number): bigint => {
    if (!isFinite(value) || isNaN(value) || value < 0) {
      return BigInt(0)
    }

    let valueStr = value.toString()

    if (valueStr.includes('e')) {
      valueStr = value.toFixed(20)
    }

    const [intPart = '0', decPart = ''] = valueStr.split('.')

    const intWei = BigInt(intPart) * BigInt(10) ** BigInt(18)

    const decimalDigits = decPart.slice(0, 18).padEnd(18, '0')
    const decWei = BigInt(decimalDigits)

    return intWei + decWei
  }, [])

  const RPC_FETCH_TIMEOUT_MS = 25_000
  const LAYERZERO_QUOTE_TIMEOUT_MS = 25_000

  const estimateContributionGasRef = useRef<
    (seq: number, estimateInputKey: string) => Promise<void>
  >(async () => {})

  // Estimate gas for the contribution transaction
  const estimateContributionGas = useCallback(async (seq: number, estimateInputKey: string) => {
    const stale = () => seq !== gasEstimateSeqRef.current
    const commitEstimate = () => {
      if (!stale()) lastSuccessfulEstimateKeyRef.current = estimateInputKey
    }

    if (!account || !address) {
      if (!stale()) setIsLoadingGasEstimate(false)
      return
    }

    const inputValue = paymentEthAmount
    if (inputValue <= 0 || !isFinite(inputValue)) {
      if (!stale()) {
        setEstimatedGas(BigInt(0))
        setCrossChainQuote(BigInt(0))
        setIsLoadingGasEstimate(false)
      }
      return
    }

    if (!payChainStable?.id || !mission?.projectId) {
      console.warn('Missing required data for gas estimation')
      if (!stale()) setIsLoadingGasEstimate(false)
      return
    }

    const isCrossChain = isCrossChainPay

    const applyGasBuffer = (rawGas: bigint, cross: boolean) => {
      const bufferPercent = cross ? 180 : 130
      return (rawGas * BigInt(bufferPercent)) / BigInt(100)
    }

    if (isCrossChain && (chainSlug === 'ethereum' || chainSlug === 'base') && ethUsdPrice) {
      const cleanUsdInput = usdInput ? usdInput.replace(/,/g, '') : '0'
      const usdValue = parseFloat(cleanUsdInput)
      if (usdValue > 0) {
        const ethAmount = usdValue / ethUsdPrice
        if (ethAmount > LAYERZERO_MAX_CONTRIBUTION_ETH) {
          if (!stale()) {
            commitEstimate()
            setCrossChainQuote(BigInt(Math.floor(0.25 * 1e18)))
            setEstimatedGas(applyGasBuffer(BigInt(300000), true))
            setIsLoadingGasEstimate(false)
          }
          return
        }
      }
    }

    if (isCrossChain && !crossChainPayContract) {
      if (!stale()) setIsLoadingGasEstimate(false)
      return
    }
    if (!isCrossChain && !primaryTerminalContract) {
      if (!stale()) setIsLoadingGasEstimate(false)
      return
    }

    try {
      let gasEstimate: bigint = BigInt(0)

      if (isCrossChain) {
        if (!output || output <= 0) {
          if (!stale()) {
            setCrossChainQuote(BigInt(0))
            setEstimatedGas(applyGasBuffer(BigInt(300000), true))
            setIsLoadingGasEstimate(false)
          }
          return
        }

        let quoteCrossChainPay: any
        try {
          const inputValueWei = toWei(inputValue)
          const outputTokens = toWei(output)

          quoteCrossChainPay = await Promise.race([
            readContract({
              contract: crossChainPayContract,
              method: 'quoteCrossChainPay' as string,
              params: [
                LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[chainSlug].toString(),
                inputValueWei,
                mission?.projectId,
                address || ZERO_ADDRESS,
                outputTokens,
                message,
                '0x00',
              ],
            }),
            new Promise<never>((_, reject) =>
              setTimeout(
                () => reject(new Error('quoteCrossChainPay timeout')),
                LAYERZERO_QUOTE_TIMEOUT_MS
              )
            ),
          ])

          if (!stale()) setCrossChainQuote(BigInt(quoteCrossChainPay))
        } catch (quoteError: any) {
          console.error('❌ LayerZero quote failed:', quoteError)
          throw quoteError
        }

        if (stale()) return

        const transaction = prepareContractCall({
          contract: crossChainPayContract,
          method: 'crossChainPay' as string,
          params: [
            LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[chainSlug].toString(),
            mission?.projectId,
            toWei(inputValue),
            address || ZERO_ADDRESS,
            (toWei(output) * BigInt(95)) / BigInt(100),
            message,
            '0x00',
          ],
          value: BigInt(quoteCrossChainPay),
        })

        try {
          const txData =
            typeof transaction.data === 'function' ? await transaction.data() : transaction.data

          const estimateResponse = await fetch('/api/rpc/estimate-gas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chainId: payChainStable.id,
              from: address,
              to: MISSION_CROSS_CHAIN_PAY_ADDRESS,
              data: txData,
              value: `0x${BigInt(quoteCrossChainPay).toString(16)}`,
            }),
            signal: AbortSignal.timeout(RPC_FETCH_TIMEOUT_MS),
          })

          if (!estimateResponse.ok) {
            const errorText = await estimateResponse.text()
            console.error('Gas estimation API error response:', errorText)
            throw new Error(
              `Gas estimation API returned ${estimateResponse.status}: ${estimateResponse.statusText}`
            )
          }

          const contentType = estimateResponse.headers.get('content-type')
          if (!contentType || !contentType.includes('application/json')) {
            const responseText = await estimateResponse.text()
            console.error('Non-JSON response from gas estimation API:', responseText)
            throw new Error('Gas estimation API returned non-JSON response')
          }

          const estimateData = await estimateResponse.json()

          if (estimateData.error) {
            console.error('❌ Gas estimation API error:', estimateData.error)
            throw new Error(estimateData.error)
          }

          gasEstimate = BigInt(estimateData.gasEstimate)
        } catch (estimationError: any) {
          console.error('❌ Gas estimation error:', estimationError)
          gasEstimate = BigInt(300000)
        }
      } else {
        if (!stale()) setCrossChainQuote(BigInt(0))

        if (!output || output <= 0) {
          if (!stale()) {
            setEstimatedGas(applyGasBuffer(BigInt(180000), false))
            setIsLoadingGasEstimate(false)
          }
          return
        }

        const transaction = prepareContractCall({
          contract: primaryTerminalContract,
          method: 'pay' as string,
          params: [
            mission?.projectId,
            JB_NATIVE_TOKEN_ADDRESS,
            toWei(inputValue),
            address,
            (toWei(output) * BigInt(95)) / BigInt(100),
            message,
            '0x00',
          ],
          value: toWei(inputValue),
        })

        try {
          const txData =
            typeof transaction.data === 'function' ? await transaction.data() : transaction.data

          const estimateResponse = await fetch('/api/rpc/estimate-gas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chainId: payChainStable.id,
              from: address,
              to: primaryTerminalAddress,
              data: txData,
              value: `0x${toWei(inputValue).toString(16)}`,
            }),
            signal: AbortSignal.timeout(RPC_FETCH_TIMEOUT_MS),
          })

          if (!estimateResponse.ok) {
            const errorText = await estimateResponse.text()
            console.error('Gas estimation API error response:', errorText)
            throw new Error(
              `Gas estimation API returned ${estimateResponse.status}: ${estimateResponse.statusText}`
            )
          }

          const contentType = estimateResponse.headers.get('content-type')
          if (!contentType || !contentType.includes('application/json')) {
            const responseText = await estimateResponse.text()
            console.error('Non-JSON response from gas estimation API:', responseText)
            throw new Error('Gas estimation API returned non-JSON response')
          }

          const estimateData = await estimateResponse.json()

          if (estimateData.error) {
            console.error('❌ Gas estimation API error:', estimateData.error)
            throw new Error(estimateData.error)
          }

          gasEstimate = BigInt(estimateData.gasEstimate)
        } catch (estimationError: any) {
          console.error('❌ Gas estimation error:', estimationError)
          gasEstimate = BigInt(180000)
        }
      }

      if (stale()) return

      const bufferPercent = isCrossChain ? 180 : 130
      const gasWithBuffer = (gasEstimate * BigInt(bufferPercent)) / BigInt(100)
      commitEstimate()
      setEstimatedGas(gasWithBuffer)
      setIsLoadingGasEstimate(false)
    } catch (error) {
      console.error(
        `Error estimating gas for ${chainSlug}:`,
        error instanceof Error ? error.message : error
      )
      if (!stale()) {
        commitEstimate()
        setEstimatedGas(applyGasBuffer(BigInt(isCrossChain ? 300000 : 180000), isCrossChain))
        // Reset the LayerZero quote on any failure (e.g. RPC timeout on
        // Ethereum, ABI mismatch, etc.) so a stale value from a previous
        // estimate doesn't linger and so the UI can exit its loading state
        // once `isLoadingGasEstimate` flips false. PaymentBreakdown will
        // render a "—" placeholder for the cross-chain fee in that case
        // rather than spinning forever.
        if (isCrossChain) setCrossChainQuote(BigInt(0))
        setIsLoadingGasEstimate(false)
      }
    }
  }, [
    account,
    address,
    primaryTerminalContract,
    crossChainPayContract,
    chainSlug,
    defaultChainSlug,
    isCrossChainPay,
    mission?.projectId,
    output,
    message,
    primaryTerminalAddress,
    payChainStable,
    ethUsdPrice,
    usdInput,
    paymentEthAmount,
    toWei,
  ])

  estimateContributionGasRef.current = estimateContributionGas

  // Required total (tx value + buffered gas) in wei for exact balance checks; ETH number for display only.
  const requiredWei = useMemo(() => {
    const cleanUsdInput = usdInput ? usdInput.replace(/,/g, '') : '0'
    const isCrossChain = isCrossChainPay

    let transactionWei: bigint
    if (isCrossChain && crossChainQuote > BigInt(0) && !layerZeroLimitExceeded) {
      // The LayerZero quote is re-read fresh at send time and can drift up
      // between the onramp purchase and the auto-contribution, so budget a
      // little above the current quote. Any excess simply stays in the wallet.
      transactionWei = (crossChainQuote * BigInt(103)) / BigInt(100)
    } else {
      const usdNum = Number(cleanUsdInput)
      if (usdInput && ethUsdPrice && Number.isFinite(usdNum) && usdNum > 0) {
        const ethFloat = usdNum / ethUsdPrice
        transactionWei = BigInt(Math.ceil(ethFloat * 1e18))
      } else {
        transactionWei = BigInt(0)
      }
    }

    // Budget gas at the wallet's reserve price, not the expected price.
    // Wallets (MetaMask etc.) refuse to sign unless
    // balance >= value + gasLimit * maxFeePerGas, and the tx we submit uses
    // maxFeePerGas (~2.4x base fee). Sizing the onramp purchase on
    // effectiveGasPrice (base + priority) covered the expected cost but left
    // the balance below the wallet's own check, producing "not enough gas"
    // right after a successful onramp. The reserve is mostly refunded — the
    // user only pays the actual fee.
    const gasPriceForBudget =
      maxFeePerGas && maxFeePerGas > effectiveGasPrice
        ? maxFeePerGas
        : effectiveGasPrice
    const baseGasCostWei =
      gasPriceForBudget && estimatedGas ? estimatedGas * gasPriceForBudget : BigInt(0)
    const safetyBuffer = BigInt(103) // 3% on gas for base-fee drift
    const gasCostWei = (baseGasCostWei * safetyBuffer) / BigInt(100)

    return transactionWei + gasCostWei
  }, [
    usdInput,
    ethUsdPrice,
    estimatedGas,
    effectiveGasPrice,
    maxFeePerGas,
    crossChainQuote,
    chainSlug,
    defaultChainSlug,
    isCrossChainPay,
    layerZeroLimitExceeded,
  ])

  const requiredEth = useMemo(
    () => parseFloat(formatUnits(requiredWei.toString(), 18)),
    [requiredWei]
  )

  const hasEnoughBalance = useMemo(() => {
    if (!fundingBalanceResolved || fundingBalanceWei === null) return false
    return requiredWei > BigInt(0) && fundingBalanceWei >= requiredWei
  }, [fundingBalanceResolved, fundingBalanceWei, requiredWei])

  // In-app onramp settling: poll the balance in place until the purchased funds
  // land, then automatically submit the contribution once (single-flight).
  useEffect(() => {
    if (!awaitingOnrampFunds) return
    if (!address) return
    if (hasEnoughBalance) {
      setAwaitingOnrampFunds(false)
      if (!inAppAutoContributeRef.current && buyMissionTokenRef.current) {
        inAppAutoContributeRef.current = true
        void Promise.resolve(buyMissionTokenRef.current()).finally(() => {
          inAppAutoContributeRef.current = false
        })
      }
      return
    }
    let cancelled = false
    const poll = async () => {
      try {
        await refetchNativeBalance()
      } catch {
        // ignore
      }
      if (!cancelled && !walletOnPayChain) {
        try {
          const wei = await fetchNativeBalanceWei(payChainStable, address)
          if (!cancelled) setRpcFundingChainWei(wei)
        } catch {
          // ignore
        }
      }
    }
    void poll()
    const intervalId = setInterval(() => {
      void poll()
    }, 4000)
    // Funds essentially always arrive within a couple of minutes; stop polling
    // after a generous window so we don't loop forever if something stalls.
    const stopId = setTimeout(() => {
      if (!cancelled) setAwaitingOnrampFunds(false)
    }, 8 * 60 * 1000)
    return () => {
      cancelled = true
      clearInterval(intervalId)
      clearTimeout(stopId)
    }
  }, [
    awaitingOnrampFunds,
    hasEnoughBalance,
    address,
    walletOnPayChain,
    payChainStable,
    refetchNativeBalance,
  ])

  const showFundingBalanceWait = Boolean(
    address &&
      !walletOnPayChain &&
      isLoadingRpcFundingBalance &&
      requiredWei > BigInt(0)
  )

  // Card / Apple-Pay funding must stay same-chain. The Coinbase onramp delivers
  // ETH to the *default* chain (Arbitrum), so if a contributor drops into the
  // funding path while the modal is pointed at Ethereum, the money lands on
  // Arbitrum while the contribution is built for the Ethereum cross-chain
  // contract — the two diverge and the tx fails ("likely to fail" / not enough
  // gas). Whenever the user lacks enough ETH on the selected chain to complete
  // the contribution, snap the pay chain back to the default so funding,
  // quoting, and the contribution all happen on Arbitrum. Users who genuinely
  // hold enough ETH on Ethereum never enter this branch (hasEnoughBalance is
  // true) and keep the cross-chain path.
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_TEST_ENV === 'true') return
    if (paymentChain) return
    if (!modalEnabled || !address) return
    // Returning from the onramp: card funds always land on the default chain,
    // so pin the whole flow there immediately (before the auto-contribution
    // can fire) rather than waiting on a balance read. Otherwise pin only when
    // the user lacks enough ETH on the selected chain to complete the
    // contribution — users who genuinely hold ETH on Ethereum keep it.
    const isOnrampReturn = router?.query?.onrampSuccess === 'true'
    if (!isOnrampReturn) {
      if (!fundingBalanceResolved) return
      if (hasEnoughBalance) return
    }
    if (payChainStable.id === DEFAULT_CHAIN_V5.id) return
    const target = chains.find((c) => c.id === DEFAULT_CHAIN_V5.id)
    if (!target) return
    setUserChosePayChainInModal(true)
    setSelectedChain(target)
  }, [
    modalEnabled,
    address,
    fundingBalanceResolved,
    hasEnoughBalance,
    payChainStable.id,
    paymentChain,
    chains,
    setSelectedChain,
    router?.query?.onrampSuccess,
  ])

  const applyMaxContribution = useCallback(() => {
    if (!ethUsdPrice || fundingBalanceWei === null || !address) return
    const maxUsd = computeContributionMaxUsd({
      balanceWei: fundingBalanceWei,
      selectedChainId: payChainStable.id,
      chainSlug,
      defaultChainSlug,
      ethUsdPrice,
    })
    if (maxUsd == null || maxUsd <= 0) return
    setUsdInput(formatInputWithCommas(maxUsd.toFixed(2)))
  }, [
    ethUsdPrice,
    fundingBalanceWei,
    address,
    chainSlug,
    payChainStable.id,
    defaultChainSlug,
    formatInputWithCommas,
    setUsdInput,
  ])

  // Calculate LayerZero cross-chain fee
  const layerZeroFeeDisplay = useMemo(() => {
    const cleanUsdInput = usdInput ? usdInput.replace(/,/g, '') : '0'
    const isCrossChain = isCrossChainPay

    if (!isCrossChain || crossChainQuote === BigInt(0)) {
      return { eth: '0', usd: '0.00' }
    }

    if (layerZeroLimitExceeded) {
      return { eth: '0', usd: '0.00' }
    }

    const contributionEth = usdInput && ethUsdPrice ? Number(cleanUsdInput) / ethUsdPrice : 0
    const quoteEth = Number(crossChainQuote) / 1e18
    const layerZeroFeeEth = quoteEth - contributionEth
    const layerZeroFeeUsd = ethUsdPrice ? layerZeroFeeEth * ethUsdPrice : 0

    return {
      eth: layerZeroFeeEth.toFixed(6),
      usd: layerZeroFeeUsd.toFixed(2),
    }
  }, [crossChainQuote, usdInput, ethUsdPrice, chainSlug, defaultChainSlug, isCrossChainPay, layerZeroLimitExceeded])

  // Calculate how much ETH the user needs to buy.
  // Treat an unresolved balance as 0 for deficit purposes — PaymentBreakdown
  // already displays null as $0 / "Add via Coinbase", and gating FundOnramp on
  // a resolved balance left users stuck with only a Close button when the
  // balance fetch was slow or failed.
  const ethDeficit = useMemo(() => {
    if (requiredWei === BigInt(0)) return 0
    const balanceWei = fundingBalanceWei ?? BigInt(0)
    if (balanceWei >= requiredWei) return 0
    const deficitWei = requiredWei - balanceWei
    return parseFloat(formatUnits(deficitWei.toString(), 18))
  }, [fundingBalanceWei, requiredWei])

  // Calculate USD equivalent
  const usdDeficit = useMemo(() => {
    if (!ethUsdPrice || ethDeficit === 0) return '0.00'

    const usdAmount = ethDeficit * ethUsdPrice

    if (usdAmount > 0 && usdAmount < 2) {
      return '2.00'
    }

    return usdAmount.toFixed(2)
  }, [ethDeficit, ethUsdPrice])

  const isAdjustedForMinimum = useMemo(() => {
    return parseFloat(usdDeficit) === 2.0 && ethDeficit > 0 && ethDeficit * ethUsdPrice < 2
  }, [usdDeficit, ethDeficit, ethUsdPrice])

  const adjustedEthDeficit = useMemo(() => {
    if (!ethUsdPrice || ethDeficit === 0) return 0

    const usdAmount = ethDeficit * ethUsdPrice

    if (usdAmount > 0 && usdAmount < 2) {
      return 2 / ethUsdPrice
    }

    return ethDeficit
  }, [ethDeficit, ethUsdPrice])

  const refreshMissionData = useCallback(() => {
    refreshTotalFunding?.()
  }, [refreshTotalFunding])

  const getQuote = useCallback(async () => {
    try {
      if (paymentEthAmount <= 0) {
        setOutput(0)
        return
      }

      if (!ruleset || !ruleset[0] || !ruleset[1]) {
        console.warn('Ruleset not ready for quote calculation')
        return
      }

      const tokensReceived = calculateTokensFromPayment(toWei(paymentEthAmount), ruleset)
      setOutput(+tokensReceived)
    } catch (error) {
      console.error('Error calculating quote:', error)
      setOutput(0)
    }
  }, [paymentEthAmount, ruleset, toWei])

  const buyMissionToken = useCallback(async () => {
    const reportMissionContribution = (txHash: unknown) => {
      const usd = parseFloat(String(usdInput || '').replace(/,/g, ''))
      const value = Number.isFinite(usd) ? usd : 0
      const valueEth = Number(paymentEthAmount)
      trackMissionContribution({
        mission_id: String(mission?.id ?? ''),
        value_eth: Number.isFinite(valueEth) ? valueEth : 0,
        value,
        transaction_id: typeof txHash === 'string' ? txHash : undefined,
        payment_method: router?.query?.onrampSuccess === 'true' ? 'card' : 'crypto',
      })
    }

    if (!account || !address) {
      console.error('No account or address available')
      return
    }
    if (!primaryTerminalContract) {
      console.error('Primary terminal contract not initialized')
      return
    }

    const emailTrim = contributorEmail.trim()
    // Each entry is a full verb phrase so we can drop them into a single
    // `Please {a} and {b}.` template without ending up with ungrammatical
    // toasts like "Please a valid email address." when only one field is
    // missing.
    const missingRequired: string[] = []
    if (!isValidContributorEmail(emailTrim)) {
      missingRequired.push('enter a valid email address')
    }
    if (!agreedToCondition) {
      missingRequired.push('agree to the Terms and Conditions')
    }
    if (missingRequired.length > 0) {
      const joined =
        missingRequired.length === 1
          ? missingRequired[0]
          : `${missingRequired.slice(0, -1).join(', ')} and ${missingRequired[missingRequired.length - 1]}`
      toast.error(`Please ${joined}.`, {
        style: toastStyle,
        duration: 6000,
      })
      return
    }

    if (isLoadingEthUsdPrice || !ethUsdPrice) {
      toast.error('Please wait for ETH price to load.', {
        style: toastStyle,
      })
      return
    }

    const inputValue = paymentEthAmount
    const usdValue = parseFloat(usdInput.replace(/,/g, '')) || 0

    if (usdInput && usdValue <= 0) {
      toast.error('Please enter a valid amount.', {
        style: toastStyle,
      })
      return
    } else if (!usdInput && inputValue <= 0) {
      toast.error('Please enter a valid amount.', {
        style: toastStyle,
      })
      return
    }

    if (!chainSlugs.includes(chainSlug)) {
      return toast.error('Mission tokens are not supported on this network.', {
        style: toastStyle,
      })
    }

    // Reset rejection state when attempting a new transaction
    setTransactionRejected(false)

    // Ensure the wallet that will SIGN is on the pay chain. We check the active
    // wallet's live chain (not the cached balance chain) because those can
    // diverge — e.g. MetaMask still on Ethereum while the pay tx targets
    // Arbitrum, which fails with "underlying network changed" or an
    // insufficient-gas prompt on the wrong network. Only act when the wallet is
    // on a *known* different chain: when the chain is unknown (undefined) we let
    // thirdweb's own switching handle it (embedded wallets, tests) rather than
    // blocking. If a required switch can't be confirmed, abort with a clear
    // error instead of signing on the wrong chain.
    // Resolve the signing wallet's live chain. Right after the onramp page
    // reload the injected connector (MetaMask etc.) can still be reconnecting
    // and momentarily report `undefined`. Previously we skipped the whole
    // guard in that case and fell through to `sendTransaction`, which signs on
    // whatever chain the wallet happens to be on — that is exactly how an
    // Ethereum cross-chain tx got fired at a wallet still sitting on Arbitrum
    // ("likely to fail"). Poll briefly so a real wallet's chain resolves before
    // we decide. A chain that stays `undefined` means an embedded/mock wallet
    // (chain-agnostic — thirdweb signs for the tx's chain), so we let it pass.
    let activeChainId = getActiveWalletChainId()
    if (activeChainId === undefined) {
      for (let i = 0; i < 20 && activeChainId === undefined; i++) {
        await new Promise((resolve) => setTimeout(resolve, 150))
        activeChainId = getActiveWalletChainId()
      }
    }
    if (activeChainId !== undefined && activeChainId !== payChainStable.id) {
      const switched = await switchWalletToPayChain()
      if (!switched) {
        const networkLabel = (payChainStable.name ?? 'the correct network').replace(
          ' One',
          ''
        )
        toast.error(
          `Please switch your wallet to ${networkLabel} to complete your contribution.`,
          { style: toastStyle }
        )
        throw new Error(`Wallet is not on the payment network (${networkLabel})`)
      }
      await refetchNativeBalance()
    }

    // Never let receipt polling spin forever. If a tx was somehow broadcast on
    // a different chain than the one we poll (the old cross-chain/wallet
    // mismatch), waitForReceipt would never resolve and the modal hung in
    // "Contributing…" indefinitely. Time out so the error path runs and the
    // user can retry instead of staring at a spinner.
    const awaitReceipt = async (submitted: any): Promise<any> =>
      Promise.race([
        waitForReceipt(submitted),
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error(
                  'Timed out waiting for the transaction to confirm. It may still complete — check your wallet activity before retrying.'
                )
              ),
            120000
          )
        ),
      ])

    try {
      flushSync(() => setContributeButtonPhase('wallet'))

      // Explicit gas fields let thirdweb skip its own RPC lookups
      // (eth_estimateGas + eth_getBlockByNumber) when serializing the tx.
      // Those lookups hit the primary browser RPC, which can be rate-limited
      // (429) — previously that aborted the contribution with "Block not
      // found" even though the wallet could broadcast fine. The values come
      // from our server gas APIs (which have RPC fallback) and are the same
      // buffered numbers the modal already shows and budgets for.
      const gasOverrides: {
        gas?: bigint
        maxFeePerGas?: bigint
        maxPriorityFeePerGas?: bigint
      } = {}
      if (estimatedGas > BigInt(0)) gasOverrides.gas = estimatedGas
      if (
        maxFeePerGas &&
        maxPriorityFeePerGas &&
        maxFeePerGas > BigInt(0) &&
        maxPriorityFeePerGas >= BigInt(0)
      ) {
        gasOverrides.maxFeePerGas = maxFeePerGas
        gasOverrides.maxPriorityFeePerGas = maxPriorityFeePerGas
      }

      let receipt: any
      if (isCrossChainPay) {
        // Never fire a cross-chain tx the wallet can't fund. If the balance on
        // this (non-default) chain doesn't cover the cross-chain cost, the tx
        // is doomed ("likely to fail") — this happens when card funding landed
        // on Arbitrum but the contribution is pointed at Ethereum. Abort with a
        // clear message instead; the same-chain effect will move the flow to
        // Arbitrum where the money actually is.
        if (
          fundingBalanceWei !== null &&
          requiredWei > BigInt(0) &&
          fundingBalanceWei < requiredWei
        ) {
          const networkLabel = (payChainStable.name ?? 'this network').replace(
            ' One',
            ''
          )
          toast.error(
            `You don't have enough ETH on ${networkLabel} for a cross-chain contribution. Switch the network to Arbitrum to contribute with the ETH you have.`,
            { style: toastStyle, duration: 8000 }
          )
          throw new Error(
            `Insufficient balance on ${networkLabel} for cross-chain contribution`
          )
        }
        // The fresh LayerZero quote read can fail when the browser RPC is
        // rate-limited. Fall back to the cached quote already fetched for the
        // fee display instead of aborting the whole contribution.
        let quoteCrossChainPay: bigint
        try {
          quoteCrossChainPay = BigInt(
            (await readContract({
              contract: crossChainPayContract,
              method: 'quoteCrossChainPay' as string,
              params: [
                LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[chainSlug].toString(),
                toWei(inputValue),
                mission?.projectId,
                address || ZERO_ADDRESS,
                toWei(output),
                message,
                '0x00',
              ],
            })) as unknown as string | number | bigint | boolean
          )
        } catch (quoteError) {
          if (crossChainQuote > BigInt(0)) {
            console.warn(
              'quoteCrossChainPay read failed; using cached quote:',
              quoteError
            )
            quoteCrossChainPay = crossChainQuote
          } else {
            throw quoteError
          }
        }
        const transaction = prepareContractCall({
          contract: crossChainPayContract,
          method: 'crossChainPay' as string,
          params: [
            LAYERZERO_SOURCE_CHAIN_TO_DESTINATION_EID[chainSlug].toString(),
            mission?.projectId,
            toWei(inputValue),
            address || ZERO_ADDRESS,
            (toWei(output) * BigInt(95)) / BigInt(100),
            message,
            '0x00',
          ],
          value: quoteCrossChainPay,
          ...gasOverrides,
        })

        const submittedOrigin = await sendTransaction({
          transaction,
          account,
        })

        // Wait for origin chain confirmation before showing success
        flushSync(() => setContributeButtonPhase('confirm'))
        const originReceipt: any = await awaitReceipt(submittedOrigin)

        // Show success UI immediately. Previously we awaited the notification
        // POST (and up to ~20s of retries) before showing confetti/closing the
        // modal, which on Ethereum could keep the user staring at a spinner
        // for 30-90s. Many users would close the tab during that window,
        // which cancelled the notification fetch and meant the Discord ping
        // was lost forever.
        confetti({
          particleCount: 150,
          spread: 100,
          origin: { y: 0.6 },
          shapes: ['circle', 'star'],
          colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
        })

        toast.success(
          'Payment successfully sent! Confirmation may take a few minutes. No further action is needed!',
          { style: toastStyle, duration: 10000 }
        )

        reportMissionContribution(originReceipt?.transactionHash)
        setInput('0')
        setUsdInput('0')
        if (isOverviewMission) {
          setShowBackPrompt(true)
        } else {
          setModalEnabled?.(false)
        }
        clearOnrampJWT()
        if (!prize && router?.query?.onrampSuccess === 'true') {
          const { onrampSuccess: _, ...restQuery } = router.query
          router.replace(
            {
              pathname: router.pathname,
              query: restQuery,
            },
            undefined,
            { shallow: true }
          )
        }

        // Fire the notification in the background with `keepalive: true` so
        // the first attempt survives a tab close. Retries (5xx, network
        // errors, transient RPC races) still happen if the page stays open.
        void (async () => {
          try {
            const accessTokenCross = await getAccessToken()
            const result = await sendContributionNotification(
              {
                txHash: originReceipt.transactionHash,
                accessToken: accessTokenCross,
                txChainSlug: chainSlug,
                projectId: mission?.projectId,
                contributorEmail: emailTrim,
                newsletterOptIn,
                isCrossChain: true,
                memo: message,
              },
              {
                keepalive: true,
                onAttemptError: ({ attempt, status, message: m, willRetry }) => {
                  console.warn(
                    `Cross-chain contribution notification attempt ${attempt} failed (status ${status}): ${m}${
                      willRetry ? ' — retrying' : ''
                    }`
                  )
                },
              }
            )
            if (!result.ok) {
              console.error(
                'Cross-chain contribution notification failed after retries:',
                result.status,
                result.message
              )
            }
          } catch (notifyErr) {
            console.error(
              'Cross-chain contribution notification error:',
              notifyErr
            )
          }
        })()

        // Settlement polling continues in the background (notification already sent)
        void (async () => {
          try {
            const destReceipt = await waitForCrossChainPayReceipt({
              client,
              srcChainId: payChainStable.id,
              originTxHash: originReceipt.transactionHash,
              destinationChain: DEFAULT_CHAIN_V5,
            })

            toast.success('Your contribution has settled—check your email for confirmation.', {
              style: toastStyle,
              duration: 8000,
            })

            if (!isCitizen) {
              try {
                const eligibilityRes = await fetch(`/api/mission/freeMint?address=${address}`)
                const eligibilityData = await eligibilityRes.json()
                if (eligibilityData?.data?.eligible) {
                  toast.success(
                    <div>
                      <Link href={'/citizen?freeMint=true'}>
                        Mission token purchased! Click to claim free citizenship!
                      </Link>
                    </div>,
                    {
                      style: toastStyle,
                    }
                  )
                }
              } catch (err) {
                console.error('Error checking free mint eligibility:', err)
              }
            } else {
              refreshMissionData()
            }
          } catch (err) {
            console.error('Cross-chain settlement follow-up failed:', err)
          }
        })()

        return
      } else {
        const transaction = prepareContractCall({
          contract: primaryTerminalContract,
          method: 'pay' as string,
          params: [
            mission?.projectId,
            JB_NATIVE_TOKEN_ADDRESS,
            toWei(inputValue),
            address,
            (toWei(output) * BigInt(95)) / BigInt(100),
            message,
            '0x00',
          ],
          value: toWei(inputValue),
          ...gasOverrides,
        })

        const submittedPay = await sendTransaction({
          transaction,
          account,
        })
        flushSync(() => setContributeButtonPhase('confirm'))
        receipt = await awaitReceipt(submittedPay)
      }

      reportMissionContribution(receipt?.transactionHash)

      // Show success UI immediately on tx confirmation. Same-chain and
      // cross-chain both settle with a Juicebox Pay on `DEFAULT_CHAIN_V5`,
      // so the notification fetch is fired into the background (with
      // `keepalive: true`) using the destination tx hash + `defaultChainSlug`
      // — never blocking the modal close, confetti, or free-mint flow on
      // the notification API's retry window.
      setInput('0')
      setUsdInput('0')

      // Show back-a-candidate prompt only for mission 4 (Overview flight on Arbitrum)
      if (isOverviewMission) {
        setShowBackPrompt(true)
      } else {
        setModalEnabled?.(false)
      }

      // Clean up onramp URL params after successful transaction
      clearOnrampJWT()
      if (!prize && router?.query?.onrampSuccess === 'true') {
        const { onrampSuccess: _, ...restQuery } = router.query
        router.replace(
          {
            pathname: router.pathname,
            query: restQuery,
          },
          undefined,
          { shallow: true }
        )
      }

      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        shapes: ['circle', 'star'],
        colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
      })

      // Fire the Discord/newsletter notification in the background. Mirrors
      // the cross-chain branch's pattern: `keepalive: true` lets the first
      // attempt survive the user closing the tab, and any retries happen
      // out-of-band so the success UI is never gated on them.
      const sameChainTxHash = receipt.transactionHash
      const sameChainProjectId = mission?.projectId
      void (async () => {
        try {
          const accessToken = await getAccessToken()
          const result = await sendContributionNotification(
            {
              txHash: sameChainTxHash,
              accessToken,
              txChainSlug: defaultChainSlug,
              projectId: sameChainProjectId,
              contributorEmail: emailTrim,
              newsletterOptIn,
            },
            {
              keepalive: true,
              onAttemptError: ({ attempt, status, message: m, willRetry }) => {
                console.warn(
                  `Contribution notification attempt ${attempt} failed (status ${status}): ${m}${
                    willRetry ? ' — retrying' : ''
                  }`
                )
              },
            }
          )
          if (!result.ok) {
            console.error(
              'Contribution notification failed after retries:',
              result.status,
              result.message
            )
          }
        } catch (notifyErr) {
          console.error('Contribution notification error:', notifyErr)
        }
      })()

      if (!isCitizen) {
        // Check free mint eligibility via the API (uses Bendystraw participants data)
        try {
          const eligibilityRes = await fetch(
            `/api/mission/freeMint?address=${address}`
          )
          const eligibilityData = await eligibilityRes.json()
          if (eligibilityData?.data?.eligible) {
            toast.success(
              <div>
                <Link href={'/citizen?freeMint=true'}>
                  Mission token purchased! Click to claim free citizenship!
                </Link>
              </div>,
              {
                style: toastStyle,
              }
            )
          }
        } catch (err) {
          console.error('Error checking free mint eligibility:', err)
        }
      } else {
        toast.success('Mission token purchased!', {
          style: toastStyle,
        })
        refreshMissionData()
      }
    } catch (error: any) {
      console.error('Error purchasing tokens:', error)
      trackMintError({
        mission_id: String(mission?.id ?? ''),
        error_type: classifyMintError(error),
        step: 'contribute',
      })
      const msg = (error?.message || '').toLowerCase()
      const isUserRejection =
        error?.code === 4001 ||
        error?.code === 'ACTION_REJECTED' ||
        msg.includes('user rejected') ||
        msg.includes('user denied') ||
        msg.includes('rejected the request')
      const isReceiptTimeout = msg.includes(
        'timed out waiting for the transaction'
      )
      if (isUserRejection) {
        // User dismissed the wallet prompt — not a failure.
        toast('Transaction cancelled.', { style: toastStyle })
      } else if (isReceiptTimeout) {
        // The tx was broadcast but we stopped waiting for the receipt; it may
        // still confirm. Don't call it a failure.
        toast(
          'Your transaction was sent and may still confirm. Check your wallet activity before retrying.',
          { style: toastStyle, icon: '⏳', duration: 8000 }
        )
      } else if (!autoContributionInFlightRef.current) {
        // Only surface the generic failure for a user-initiated attempt. The
        // automatic post-onramp flow retries and shows its own notice, so a
        // toast here would flash "failed" right before a successful retry.
        toast.error('Failed to purchase tokens', {
          style: toastStyle,
        })
      }
      throw error
    } finally {
      setContributeButtonPhase('idle')
    }
  }, [
    account,
    primaryTerminalContract,
    mission,
    paymentEthAmount,
    address,
    output,
    message,
    refreshMissionData,
    chainSlug,
    chainSlugs,
    agreedToCondition,
    defaultChainSlug,
    crossChainPayContract,
    payChainStable,
    isLoadingEthUsdPrice,
    ethUsdPrice,
    usdInput,
    setModalEnabled,
    isCitizen,
    router,
    setUsdInput,
    contributorEmail,
    newsletterOptIn,
    isOverviewMission,
    prize,
    toWei,
    getActiveWalletChainId,
    switchWalletToPayChain,
    refetchNativeBalance,
    estimatedGas,
    maxFeePerGas,
    maxPriorityFeePerGas,
    crossChainQuote,
    clearOnrampJWT,
  ])

  // Calculate quote when payment amount or ruleset changes (aligned with USD → ETH, not rounded `input`)
  useEffect(() => {
    if (paymentEthAmount > 0 && ruleset && ruleset[0] && ruleset[1]) {
      getQuote()
    } else if (paymentEthAmount <= 0) {
      setOutput(0)
    }
  }, [paymentEthAmount, getQuote, ruleset])

  /**
   * Distinguish "we don't yet have the data needed to compute the quote"
   * from "your contribution genuinely rounds to 0 tokens". Without this,
   * a transient ETH/USD price failure (Etherscan rate-limit, etc.) would
   * leave `ethUsdPrice = 0`, gate `paymentEthAmount` to 0, and the
   * "You receive" line would silently show "0 $OVERVIEW" with no signal
   * to the user that anything is loading.
   */
  const cleanUsdInputForQuote =
    typeof usdInput === 'string' ? usdInput.replace(/,/g, '') : ''
  const numericUsdInputForQuote = parseFloat(cleanUsdInputForQuote)
  const userTypedUsdAmount =
    Number.isFinite(numericUsdInputForQuote) && numericUsdInputForQuote > 0
  const rulesetReadyForQuote = !!(ruleset && ruleset[0] && ruleset[1])
  const isQuoteLoading =
    userTypedUsdAmount &&
    output === 0 &&
    (isLoadingEthUsdPrice ||
      !ethUsdPrice ||
      !rulesetReadyForQuote ||
      paymentEthAmount <= 0)

  // Update ETH input when USD changes
  useEffect(() => {
    if (usdInput && ethUsdPrice) {
      const finalNumericValue = usdInput.replace(/,/g, '')
      if (!isNaN(Number(finalNumericValue))) {
        setInput((Number(finalNumericValue) / ethUsdPrice).toFixed(6))
      }
    }
  }, [usdInput, ethUsdPrice])

  // Estimate gas on meaningful input change only (debounced). Ref + key cache avoids re-quote on eth price / contract identity churn.
  useEffect(() => {
    if (!modalEnabled) {
      lastSuccessfulEstimateKeyRef.current = null
      if (gasEstimateDebounceRef.current) {
        clearTimeout(gasEstimateDebounceRef.current)
        gasEstimateDebounceRef.current = null
      }
      gasEstimateSeqRef.current += 1
      return
    }

    if (gasEstimateDebounceRef.current) {
      clearTimeout(gasEstimateDebounceRef.current)
      gasEstimateDebounceRef.current = null
    }

    const cleanUsdInput = usdInput ? usdInput.replace(/,/g, '') : '0'
    const usdValue = parseFloat(cleanUsdInput)

    if (!(usdValue > 0 && paymentEthAmount > 0)) {
      gasEstimateSeqRef.current += 1
      setIsLoadingGasEstimate(false)
      setEstimatedGas(BigInt(0))
      setCrossChainQuote(BigInt(0))
      lastSuccessfulEstimateKeyRef.current = null
      return
    }

    const estimateInputKey = `${payChainStable.id}:${chainSlug}:${defaultChainSlug}:${cleanUsdInput}:${paymentEthAmount}:${output}:${message}`

    if (lastSuccessfulEstimateKeyRef.current === estimateInputKey) {
      setIsLoadingGasEstimate(false)
      return
    }

    setIsLoadingGasEstimate(true)
    const runSeq = ++gasEstimateSeqRef.current

    gasEstimateDebounceRef.current = setTimeout(() => {
      gasEstimateDebounceRef.current = null
      if (runSeq !== gasEstimateSeqRef.current) return
      void estimateContributionGasRef.current(runSeq, estimateInputKey)
    }, 600)

    return () => {
      if (gasEstimateDebounceRef.current) {
        clearTimeout(gasEstimateDebounceRef.current)
        gasEstimateDebounceRef.current = null
      }
    }
  }, [
    modalEnabled,
    usdInput,
    paymentEthAmount,
    payChainStable.id,
    chainSlug,
    defaultChainSlug,
    output,
    message,
  ])

  buyMissionTokenRef.current = buyMissionToken

  // Use the onramp auto-transaction hook for handling post-onramp flow
  useOnrampAutoTransaction({
    address,
    context: contributionContext,
    expectedChainSlug: chainSlug,
    refetchNativeBalance: async () => {
      await refetchNativeBalance()
    },
    onTransaction: async () => {
      autoContributionInFlightRef.current = true
      try {
        await buyMissionToken()
      } catch (error) {
        setTransactionRejected(true)
        setIsAutoTriggering(false)
        throw error
      } finally {
        autoContributionInFlightRef.current = false
      }
    },
    onFormRestore: (restored: any) => {
      const fd = restored?.formData ?? restored
      if (fd?.usdAmount) {
        setUsdInput(fd.usdAmount)
      }
      if (typeof fd?.agreed === 'boolean') {
        setAgreedToCondition(fd.agreed)
      }
      if (fd?.message) {
        setMessage(fd.message)
      }
      if (typeof fd?.contributorEmail === 'string') {
        setContributorEmail(fd.contributorEmail)
      }
      if (typeof fd?.newsletterOptIn === 'boolean') {
        setNewsletterOptIn(fd.newsletterOptIn)
      }
      setIsAutoTriggering(true)
    },
    checkBalanceSufficient: async () => {
      return !!hasEnoughBalance
    },
    shouldProceed: (restored: any) => {
      const fd = restored?.formData ?? restored
      const agreed = fd?.agreed ?? agreedToCondition
      const amount = fd?.usdAmount || usdInput
      return agreed && amount && parseFloat(amount.replace(/,/g, '')) > 0
    },
    restoreCache: () => {
      // For mission flow, the "cache" is the JWT payload
      // We decode it here to get the form data
      const storedJWT = getStoredJWT()
      if (!storedJWT) return null
      try {
        const parts = storedJWT.split('.')
        if (parts.length !== 3) return null
        const payload = JSON.parse(atob(parts[1]))
        return {
          formData: {
            usdAmount: payload.usdAmount,
            agreed: payload.agreed,
            message: payload.message,
            selectedWallet: payload.selectedWallet,
            chainSlug: payload.chainSlug,
            contributorEmail: payload.contributorEmail,
            newsletterOptIn: payload.newsletterOptIn,
          },
        }
      } catch {
        return null
      }
    },
    getChainSlugFromCache: (restored: any) => {
      const cached = restored?.formData?.chainSlug ?? restored?.chainSlug
      // JWTs minted before a chain was removed from the supported list (e.g.
      // the retired Ethereum cross-chain path) must not auto-fire on a chain
      // we no longer pay on. Returning undefined makes the hook verify
      // against the current chain instead, which mismatches the stale JWT
      // and clears it — the user just sees the normal contribute form.
      return chainSlugs.includes(cached) ? cached : undefined
    },
    setSelectedWallet,
    waitForReady: () => {
      return !isLoadingGasEstimate && estimatedGas > BigInt(0) && effectiveGasPrice > BigInt(0)
    },
    waitForReadyMaxAttempts: 60,
    waitForReadyDelayMs: 500,
  })

  // Refresh balance immediately when returning from Coinbase onramp
  useEffect(() => {
    const isPostOnramp = router?.query?.onrampSuccess === 'true'
    // Check address instead of account to support E2E tests with mock addresses
    if (isPostOnramp && address) {
      // Immediately refresh balance when returning from onramp
      refetchNativeBalance()
      const timeoutId = setTimeout(() => {
        refetchNativeBalance()
      }, 2000)

      // In dev mode, also refresh more aggressively to catch balance updates
      if (process.env.NEXT_PUBLIC_ENV === 'dev') {
        const devRefreshInterval = setInterval(() => {
          refetchNativeBalance()
        }, 1000)

        // Stop refreshing after 10 seconds in dev mode
        const devTimeout = setTimeout(() => {
          clearInterval(devRefreshInterval)
        }, 10000)

        return () => {
          clearTimeout(timeoutId)
          clearInterval(devRefreshInterval)
          clearTimeout(devTimeout)
        }
      }

      return () => clearTimeout(timeoutId)
    }
  }, [router?.query?.onrampSuccess, account, address, refetchNativeBalance])


  // Callback to receive quote data from CBOnramp
  const handleCoinbaseQuote = useCallback(
    (ethAmount: number, paymentSubtotal: number, paymentTotal: number, totalFees: number) => {
      setCoinbaseEthReceive(ethAmount)
      setCoinbasePaymentSubtotal(paymentSubtotal)
      setCoinbasePaymentTotal(paymentTotal)
      setCoinbaseTotalFees(totalFees)

      const topUpWei = BigInt(Math.ceil(ethAmount * 1e18))
      const currentWei = fundingBalanceWei ?? BigInt(0)
      const totalAfterWei = currentWei + topUpWei
      const isInsufficient = totalAfterWei < requiredWei

      setCoinbaseEthInsufficient(isInsufficient)
    },
    [fundingBalanceWei, requiredWei]
  )

  // Clear Coinbase fee state when user no longer needs onramp
  useEffect(() => {
    if (hasEnoughBalance || ethDeficit === 0) {
      setCoinbaseEthReceive(null)
      setCoinbasePaymentSubtotal(undefined)
      setCoinbasePaymentTotal(undefined)
      setCoinbaseTotalFees(undefined)
      setCoinbaseEthInsufficient(false)
    }
  }, [hasEnoughBalance, ethDeficit])

  // Clear parameter when modal is closed
  const handleModalClose = useCallback(() => {
    setShowBackPrompt(false)
    if (setModalEnabled) {
      setModalEnabled(false)
    }

    // Reset all auto-trigger states
    setTransactionRejected(false)
    setIsAutoTriggering(false)
    setJwtVerificationError(null)

    // Clear Coinbase fee state
    setCoinbaseEthReceive(null)
    setCoinbasePaymentSubtotal(undefined)
    setCoinbasePaymentTotal(undefined)
    setCoinbaseTotalFees(undefined)
    setCoinbaseEthInsufficient(false)

    setRpcFundingChainWei(null)
    setIsLoadingRpcFundingBalance(false)

    clearOnrampJWT()
    setContributorEmail('')
    setNewsletterOptIn(false)

    // PrizePoolSlot owns prize return cleanup, including the loading and error states.
    if (!prize && router?.query?.onrampSuccess === 'true') {
      const { onrampSuccess: _, ...restQuery } = router.query
      router.replace(
        {
          pathname: router.pathname,
          query: restQuery,
        },
        undefined,
        { shallow: true }
      )
    }
  }, [setModalEnabled, router, clearOnrampJWT, prize])

  const prizeReturnPath = prize ? `${prize.path}?fundProject=${mission.projectId}` : undefined
  const saveOnrampForm = async () => {
    const saved = await generateOnrampJWT({
      address: address || '',
      chainSlug: getChainSlug(onrampFundingChain),
      usdAmount: usdInput.replace(/,/g, ''),
      agreed: agreedToCondition,
      message: message || '',
      selectedWallet,
      missionId: mission?.id?.toString(),
      context: contributionContext,
      contributorEmail: contributorEmail.trim(),
      newsletterOptIn,
    })
    if (prize && !saved) {
      throw new Error('Could not save the prize contribution for checkout. Please try again.')
    }
  }

  const showEstimatedGas = useMemo(() => {
    return usdInput && parseFloat(usdInput) > 0
  }, [usdInput])

  if (!modalEnabled) return null

  return (
    <Modal
      id="mission-contribute-modal"
      setEnabled={handleModalClose}
      size="xl"
      showCloseButton={false}
    >
      <div className="p-4 sm:p-8 bg-gradient-to-br from-gray-900/95 via-blue-900/20 to-purple-900/15 backdrop-blur-2xl rounded-2xl border border-white/10 shadow-2xl">
        <MissionContributeModalHeader
          prize={!!prize}
          missionName={prize?.title || mission?.metadata?.name}
          onClose={handleModalClose}
          compact={compact}
        />

        <div className="space-y-5">
          {showBackPrompt ? (
            <div className="space-y-6 py-4">
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-green-500/30 to-emerald-500/20 flex items-center justify-center border border-green-500/30">
                  <span className="text-3xl">✓</span>
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">You contributed!</h3>
                <p className="text-gray-400 text-sm max-w-md mx-auto">
                  Your support helps build the future of space. Back a candidate on the leaderboard to amplify your impact in the community.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href={`/frank?tab=leaderboard&from=mission&missionId=${mission?.id ?? ''}`}
                  className="flex-1 flex justify-center items-center px-6 py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-semibold rounded-xl transition-all duration-300 shadow-lg hover:shadow-purple-500/20"
                >
                  Back a Candidate
                </Link>
                <button
                  type="button"
                  onClick={handleModalClose}
                  className="flex-1 px-6 py-3.5 bg-slate-800/60 hover:bg-slate-700/60 border border-white/10 text-white font-medium rounded-xl transition-all duration-300"
                >
                  Done for now
                </button>
              </div>
            </div>
          ) : isAutoTriggering ? (
            <MissionContributeAutoTriggeringView
              account={account}
              isVerifyingJWT={isVerifyingJWT}
              onrampJWTPayload={null}
              getStoredJWT={getStoredJWT}
              jwtVerificationError={jwtVerificationError}
              hasEnoughBalance={hasEnoughBalance}
              isLoadingGasEstimate={isLoadingGasEstimate}
              usdInput={usdInput}
              missionName={mission?.metadata?.name}
              onDismissError={() => {
                setJwtVerificationError(null)
                setIsAutoTriggering(false)
                clearOnrampJWT()
              }}
              router={router}
              formatWithCommas={formatWithCommas}
            />
          ) : (
            <>
              <MissionContributeStatusNotices
                onrampSuccess={router?.query?.onrampSuccess === 'true'}
                transactionRejected={transactionRejected}
                hasEnoughBalance={hasEnoughBalance}
                ethDeficit={ethDeficit}
              />

              {!payChainWalletNoticeDismissed && showPayChainWalletMismatch && (
                <div className="mb-4 rounded-xl border border-cyan-500/35 bg-gradient-to-r from-cyan-950/50 to-slate-900/60 px-4 py-3.5">
                  <p className="text-sm text-gray-200 leading-relaxed">
                    Your wallet is on{' '}
                    <span className="font-semibold text-cyan-200">
                      {(nativeBalanceChain?.name ?? 'another network').replace(' One', '')}
                    </span>
                    , but this payment uses{' '}
                    <span className="font-semibold text-cyan-200">
                      {(payChainStable.name ?? 'network').replace(' One', '')}
                    </span>
                    . Use the button to switch your wallet, or pick another network in the selector.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <StandardButton
                      className="gradient-2 rounded-full text-sm px-5 py-2.5"
                      onClick={() => void switchWalletToPayChain()}
                    >
                      {`Switch wallet to ${(payChainStable.name ?? 'network').replace(' One', '')}`}
                    </StandardButton>
                    <button
                      type="button"
                      className="text-sm font-medium text-gray-400 hover:text-white transition-colors"
                      onClick={() => setPayChainWalletNoticeDismissed(true)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}

              {!fundingChainBannerDismissed &&
                (walletOnPayChain ||
                  (payChainWalletNoticeDismissed && showPayChainWalletMismatch)) && (
                  <MissionFundingChainBanner
                    enabled={fundingBannerEnabled}
                    chains={chains}
                    fundingPickReady={fundingPickReady}
                    recommendedChain={recommendedFundingChain}
                    fundingChainBalances={fundingChainBalances}
                    onDismiss={() => setFundingChainBannerDismissed(true)}
                  />
                )}

              <div className="space-y-3">
                <label className="text-gray-300 font-medium text-sm uppercase tracking-wider">
                  Network
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <NetworkSelector
                      chains={chains}
                      align="left"
                      displayChain={
                        !userChosePayChainInModal &&
                        fundingDisplayChain != null &&
                        selectedChain.id !== fundingDisplayChain.id
                          ? fundingDisplayChain
                          : undefined
                      }
                      onUserSelectChain={() =>
                        setUserChosePayChainInModal(true)
                      }
                    />
                  </div>
                  {/* Help text aimed at first-time contributors who aren't
                      sure which network to pick. If you don't have ETH,
                      Arbitrum is the cheapest, most reliable choice. */}
                  <Tooltip
                    text="Not sure what network? Choose whichever chain you have ETH on. If you don't have ETH then choose Arbitrum."
                    compact
                  >
                    ?
                  </Tooltip>
                </div>
              </div>

              {/* Contribution amount — primary input */}
              <div className="space-y-2">
                <label
                  htmlFor="payment-input"
                  className="flex items-center gap-2 text-white font-semibold text-sm uppercase tracking-wider"
                >
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/25 text-cyan-200 text-[11px] font-bold ring-1 ring-cyan-400/40">
                    1
                  </span>
                  Enter contribution amount
                </label>
                <p className="text-gray-400 text-xs sm:text-sm">
                  Type the amount of USD you want to contribute. We&apos;ll convert it to ETH for
                  you.
                </p>
                <div className="bg-slate-950/90 border-2 border-cyan-500/40 ring-2 ring-cyan-500/15 shadow-lg shadow-cyan-500/10 rounded-xl p-4 sm:p-6 transition-all focus-within:border-cyan-400/70 focus-within:ring-cyan-400/30 focus-within:shadow-cyan-500/25">
                  <label
                    htmlFor="payment-input"
                    className="block cursor-text"
                  >
                    <div className="flex items-baseline justify-center gap-1 sm:gap-2 min-w-0">
                      <span className={`text-cyan-200/80 font-bold shrink-0 select-none ${compact ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-5xl'}`}>
                        $
                      </span>
                      <input
                        id="payment-input"
                        type="text"
                        inputMode="decimal"
                        autoFocus
                        autoComplete="off"
                        aria-label="Contribution amount in USD"
                        className={`min-w-0 flex-1 max-w-[14ch] bg-transparent border-none outline-none text-white text-center font-bold tracking-tight placeholder-white/25 focus:placeholder-white/40 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${compact ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-6xl'}`}
                        value={usdInput}
                        onChange={handleUsdInputChange}
                        placeholder="Amount"
                        maxLength={15}
                      />
                      <span className={`text-gray-300 font-bold shrink-0 select-none ${compact ? 'text-sm sm:text-base' : 'text-xl sm:text-2xl'}`}>
                        USD
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-1.5">
                      <Image
                        src="/coins/ETH.svg"
                        alt=""
                        width={14}
                        height={14}
                        className="w-3.5 h-3.5 opacity-60"
                      />
                      {hasPositiveContributionUsd(usdInput) ? (
                        calculateEthAmount() ? (
                          <p className="text-gray-400 text-xs sm:text-sm tabular-nums">
                            ≈ {calculateEthAmount()} ETH
                          </p>
                        ) : (
                          <p className="text-gray-400 text-xs sm:text-sm">Calculating ETH…</p>
                        )
                      ) : (
                        <p className="text-gray-500 text-xs sm:text-sm">
                          Enter an amount to see ETH
                        </p>
                      )}
                    </div>
                  </label>

                  {/* Quick amount presets — power-of-ten ladder so users can
                      jump from a small "try it" contribution to a serious
                      one in a single tap. */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {[10, 100, 1000, 10000].map((preset) => {
                      const isActive =
                        parseFloat((usdInput || '').replace(/,/g, '')) === preset
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            handleUsdInputChange({
                              target: { value: String(preset) },
                            } as React.ChangeEvent<HTMLInputElement>)
                          }}
                          className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors border ${
                            isActive
                              ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                              : 'bg-white/5 hover:bg-white/15 border-white/15 text-white'
                          }`}
                        >
                          ${preset.toLocaleString('en-US')}
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <p className="text-gray-400 text-xs sm:text-sm">
                      <span className="text-gray-500 uppercase tracking-wide mr-1">Balance</span>
                      <span className="text-white font-medium tabular-nums">
                        {fundingBalanceResolved && fundingBalanceWei != null
                          ? `${formatEthFiveSigFigs(
                              parseFloat(formatUnits(fundingBalanceWei.toString(), 18))
                            )} ETH`
                          : isLoadingRpcFundingBalance && !walletOnPayChain
                          ? '…'
                          : '—'}
                      </span>
                      {fundingBalanceResolved &&
                        fundingBalanceWei != null &&
                        fundingBalanceWei > BigInt(0) &&
                        ethUsdPrice != null &&
                        ethUsdPrice > 0 && (
                          <span className="text-gray-400 tabular-nums ml-1">
                            (~$
                            {(
                              parseFloat(formatUnits(fundingBalanceWei.toString(), 18)) *
                              ethUsdPrice
                            ).toLocaleString('en-US', {
                              maximumFractionDigits: 2,
                              minimumFractionDigits: 2,
                            })}
                            )
                          </span>
                        )}
                      <span className="text-gray-500 text-[11px] sm:text-xs ml-1">
                        on {(payChainStable.name ?? 'network').replace(' One', '')}
                        {!walletOnPayChain && fundingBalanceResolved ? (
                          <span className="text-cyan-400/90"> — switch wallet to this network to pay</span>
                        ) : null}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={applyMaxContribution}
                      disabled={
                        !address ||
                        fundingBalanceWei == null ||
                        fundingBalanceWei <= BigInt(0) ||
                        !ethUsdPrice ||
                        isLoadingEthUsdPrice
                      }
                      className="self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide bg-white/10 hover:bg-white/15 border border-white/15 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      Max
                    </button>
                  </div>
                </div>
              </div>

              {/* Token quote — read-only output (not a second input) */}
              <div className="space-y-3">
                <p className="text-gray-500 font-medium text-sm uppercase tracking-wider">
                  You receive
                </p>
                <div className="bg-slate-900/50 border border-white/[0.07] rounded-xl p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                    <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full overflow-hidden border border-white/10 shrink-0">
                        <Image
                          src={getIPFSGateway(mission?.metadata.logoUri)}
                          width={48}
                          height={48}
                          className="w-full h-full object-cover"
                          alt={`${token?.tokenSymbol || 'Token'} logo`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-white text-lg">{token?.tokenSymbol || 'Tokens'}</p>
                        {(() => {
                          const sym = (token?.tokenSymbol || '').trim()
                          const name = (token?.tokenName || '').trim()
                          if (!name || name.toLowerCase() === sym.toLowerCase()) return null
                          return <p className="text-gray-500 text-xs">{name}</p>
                        })()}
                      </div>
                    </div>
                    <div
                      className="text-left sm:text-right border-t sm:border-t-0 border-white/[0.08] pt-3 sm:pt-0 sm:border-l sm:pl-4 sm:min-w-[10rem]"
                      role="status"
                      aria-live="polite"
                      aria-label={
                        isQuoteLoading
                          ? `Calculating ${token?.tokenSymbol || 'token'} quote`
                          : `${token?.tokenSymbol || 'Tokens'}: ${formatContributionOutput(output)}`
                      }
                    >
                      {isQuoteLoading ? (
                        <div className="flex items-center gap-2 sm:justify-end">
                          <LoadingSpinner className="scale-50" />
                          <p className="text-white/60 text-sm">Calculating…</p>
                        </div>
                      ) : (
                        <p className={`font-bold text-emerald-200/95 tabular-nums tracking-tight sm:text-right ${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'}`}>
                          {formatContributionOutput(output)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Conditional Content Based on Balance */}
              {layerZeroLimitExceeded ? (
                // LayerZero limit exceeded
                <div className="space-y-6 pt-2">
                  <div className="bg-gradient-to-r from-blue-500/15 to-purple-500/10 backdrop-blur-sm border border-blue-500/30 rounded-xl p-4 sm:p-6">
                    <div className="flex items-start gap-3 sm:gap-4">
                      <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-blue-500/30 to-purple-500/20 rounded-xl flex items-center justify-center border border-blue-500/20">
                        <span className="text-2xl">💡</span>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-white font-semibold text-lg mb-3">How to Proceed</h4>
                        <div className="space-y-3 text-sm text-gray-300">
                          <p>
                            <strong className="text-blue-300">Option 1:</strong> Reduce your
                            contribution to under $
                            {(LAYERZERO_MAX_CONTRIBUTION_ETH * (ethUsdPrice || 0)).toFixed(0)} USD (
                            + fees)
                          </p>
                          <p>
                            <strong className="text-blue-300">Option 2:</strong> Switch to Arbitrum
                            network and contribute any amount without limits
                          </p>
                          <p>
                            <strong className="text-blue-300">Option 3:</strong> Split your
                            contribution into multiple transactions
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : showFundingBalanceWait ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-gray-400">
                  <LoadingSpinner width="w-8" height="h-8" />
                  <p className="text-sm text-center max-w-sm">
                    Checking your ETH balance on {(payChainStable.name ?? 'this network').replace(' One', '')}…
                  </p>
                </div>
              ) : hasEnoughBalance ? (
                // User has enough balance
                <>
                  {/* Message Input */}
                  <div className="space-y-3">
                    <label className="text-gray-300 font-medium text-sm uppercase tracking-wider">
                      Message (Optional)
                    </label>
                    <input
                      id="payment-message-input"
                      type="text"
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white placeholder-gray-500 hover:bg-black/40 hover:border-white/20 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30"
                      placeholder="Add a public message to this payment"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      maxLength={100}
                    />
                  </div>
                  {/* Payment Breakdown */}
                  {ethUsdPrice && usdInput && (
                    <PaymentBreakdown
                      usdInput={usdInput}
                      chainSlug={chainSlug}
                      defaultChainSlug={defaultChainSlug}
                      layerZeroLimitExceeded={layerZeroLimitExceeded}
                      isLoadingGasEstimate={isLoadingGasEstimate}
                      layerZeroFeeDisplay={layerZeroFeeDisplay}
                      showEstimatedGas={showEstimatedGas as boolean}
                      gasCostDisplay={gasCostDisplay}
                      requiredEth={requiredEth}
                      requiredWei={requiredWei}
                      ethUsdPrice={ethUsdPrice}
                      nativeBalance={
                        fundingBalanceWei != null
                          ? parseFloat(formatUnits(fundingBalanceWei.toString(), 18))
                          : undefined
                      }
                      nativeBalanceWei={fundingBalanceWei}
                      showCurrentBalance={true}
                      showNeedToBuy={true}
                      coinbasePaymentSubtotal={coinbasePaymentSubtotal}
                      coinbaseTotalFees={coinbaseTotalFees}
                      coinbasePaymentTotal={coinbasePaymentTotal}
                      coinbaseEthReceive={coinbaseEthReceive}
                      isAdjustedForMinimum={isAdjustedForMinimum}
                      coinbaseEthInsufficient={coinbaseEthInsufficient}
                    />
                  )}

                  <div className="bg-gradient-to-r from-slate-800/30 to-slate-900/40 backdrop-blur-sm rounded-xl p-3 sm:p-5 border border-white/10 flex flex-col gap-3">
                    <div>
                      <label
                        htmlFor="contribution-contributor-email-direct"
                        className="text-gray-300 font-medium text-sm uppercase tracking-wider"
                      >
                        Email{' '}
                        <span className="text-red-400 normal-case font-semibold">
                          (required)
                        </span>
                      </label>
                      <p className="text-sm text-gray-300 leading-relaxed mt-2">
                        We will use this email to send you relevant updates about the mission and
                        contact you for any reward tiers you are eligible for. Thank you for
                        contributing!
                      </p>
                    </div>
                    <input
                      id="contribution-contributor-email-direct"
                      type="email"
                      autoComplete="email"
                      required
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white placeholder-gray-500 hover:bg-black/40 hover:border-white/20 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30"
                      placeholder="you@example.com"
                      value={contributorEmail}
                      onChange={(e) => {
                        const v = e.target.value
                        setContributorEmail(v)
                        if (!v.trim() && newsletterOptIn) setNewsletterOptIn(false)
                      }}
                    />
                    <ConditionCheckbox
                      id="contribution-newsletter-checkbox-direct"
                      label={newsletterCheckboxLabel}
                      agreedToCondition={newsletterOptIn}
                      setAgreedToCondition={setNewsletterOptIn}
                      disabled={!isValidContributorEmail(contributorEmail.trim())}
                    />
                  </div>

                  {/* Terms Checkbox */}
                  <div className="bg-gradient-to-r from-slate-800/30 to-slate-900/40 backdrop-blur-sm rounded-xl p-3 sm:p-5 border border-white/10 flex flex-col gap-3">
                    <div>
                      <p className="text-gray-300 font-medium text-sm uppercase tracking-wider">
                        Terms and Conditions{' '}
                        <span className="text-red-400 normal-case font-semibold">
                          (required)
                        </span>
                      </p>
                    </div>
                    <MissionRefundNotice refundPeriod={refundPeriod} isOverviewMission={isOverviewMission} />
                    <MissionTokenNotice />
                    <ConditionCheckbox
                      id="contribution-terms-checkbox"
                      label={contributionTermsCheckboxLabel}
                      agreedToCondition={agreedToCondition}
                      setAgreedToCondition={setAgreedToCondition}
                    />
                  </div>

                  {/* LayerZero Limit Warning */}
                  {layerZeroLimitExceeded && (
                    <div className="bg-red-500/10 backdrop-blur-sm border border-red-500/30 rounded-xl p-3 sm:p-5">
                      <p className="text-red-300 text-sm font-semibold mb-2">
                        Contribution Limit Exceeded
                      </p>
                      <p className="text-red-200/80 text-sm leading-relaxed">
                        Cross-chain contributions from{' '}
                        {chainSlug === 'ethereum'
                          ? 'Ethereum'
                          : chainSlug === 'base'
                          ? 'Base'
                          : 'this network'}{' '}
                        are limited to {LAYERZERO_MAX_ETH} ETH (~$
                        {(LAYERZERO_MAX_CONTRIBUTION_ETH * (ethUsdPrice || 0)).toFixed(0)}) per
                        transaction due to LayerZero protocol limits (0.24 ETH total including
                        fees).
                      </p>
                      <p className="text-red-200/80 text-sm mt-3 leading-relaxed">
                        Please reduce your contribution amount or split it into multiple
                        transactions. Alternatively, you can contribute directly on Arbitrum without
                        limits.
                      </p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-col md:flex-row gap-4 pt-6">
                    <button
                      type="button"
                      className="flex-1 bg-gradient-to-r from-slate-800/60 to-slate-700/50 backdrop-blur-sm border border-white/10 hover:border-white/20 hover:from-slate-700/60 hover:to-slate-600/50 text-white py-4 px-6 rounded-xl font-medium transition-all duration-300"
                      onClick={handleModalClose}
                    >
                      Cancel
                    </button>
                    <PrivyWeb3Button
                      label={
                        !hasPositiveContributionUsd(usdInput)
                          ? 'Enter an amount'
                          : layerZeroLimitExceeded
                          ? 'Contribution Limit Exceeded'
                          : !chainSlugs.includes(chainSlug)
                          ? `Switch Network`
                          : `Contribute $${formattedUsdInput} USD`
                      }
                      signInLabel={
                        hasPositiveContributionUsd(usdInput)
                          ? `Sign in to contribute $${formattedUsdInput} USD`
                          : undefined
                      }
                      loadingLabel={
                        contributeButtonPhase === 'confirm'
                          ? 'Awaiting Confirmation. Please wait.'
                          : contributeButtonPhase === 'wallet'
                          ? 'Waiting for your confirmation. Please wait.'
                          : undefined
                      }
                      id="contribute-button"
                      className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:from-gray-700 disabled:to-gray-600 text-white py-4 px-6 rounded-xl font-semibold transition-all duration-300 transform hover:scale-[1.02] disabled:hover:scale-100 shadow-xl shadow-purple-500/20 hover:shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                      action={buyMissionToken}
                      isDisabled={
                        !usdInput ||
                        parseFloat((usdInput as string).replace(/,/g, '')) <= 0 ||
                        !chainSlugs.includes(chainSlug) ||
                        isLoadingGasEstimate ||
                        isLoadingEthUsdPrice ||
                        layerZeroLimitExceeded
                      }
                    />
                  </div>
                </>
              ) : (
                // User needs more ETH - show CBOnramp
                <div className="space-y-5">
                  {/* Message Input */}
                  <div className="space-y-3">
                    <label className="text-gray-300 font-medium text-sm uppercase tracking-wider">
                      Message (Optional)
                    </label>
                    <input
                      id="payment-message-input-onramp"
                      type="text"
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white placeholder-gray-500 hover:bg-black/40 hover:border-white/20 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30"
                      placeholder="Add a public message to this payment"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      maxLength={100}
                    />
                  </div>

                  {/* Show balance breakdown if user has some ETH */}
                  {usdInput && ethUsdPrice && (
                    <PaymentBreakdown
                      usdInput={usdInput}
                      chainSlug={chainSlug}
                      defaultChainSlug={defaultChainSlug}
                      layerZeroLimitExceeded={layerZeroLimitExceeded}
                      isLoadingGasEstimate={isLoadingGasEstimate}
                      layerZeroFeeDisplay={layerZeroFeeDisplay}
                      showEstimatedGas={showEstimatedGas as boolean}
                      gasCostDisplay={gasCostDisplay}
                      requiredEth={requiredEth}
                      requiredWei={requiredWei}
                      ethUsdPrice={ethUsdPrice}
                      nativeBalance={
                        fundingBalanceWei != null
                          ? parseFloat(formatUnits(fundingBalanceWei.toString(), 18))
                          : undefined
                      }
                      nativeBalanceWei={fundingBalanceWei}
                      showCurrentBalance={true}
                      showNeedToBuy={true}
                      coinbasePaymentSubtotal={coinbasePaymentSubtotal}
                      coinbaseEthReceive={coinbaseEthReceive}
                      isAdjustedForMinimum={isAdjustedForMinimum}
                      coinbaseEthInsufficient={coinbaseEthInsufficient}
                      coinbaseTotalFees={coinbaseTotalFees}
                      coinbasePaymentTotal={coinbasePaymentTotal}
                    />
                  )}

                  <div className="bg-gradient-to-r from-slate-800/30 to-slate-900/40 backdrop-blur-sm rounded-xl p-3 sm:p-5 border border-white/10 flex flex-col gap-3">
                    <div>
                      <label
                        htmlFor="contribution-contributor-email-onramp"
                        className="text-gray-300 font-medium text-sm uppercase tracking-wider"
                      >
                        Email{' '}
                        <span className="text-red-400 normal-case font-semibold">
                          (required)
                        </span>
                      </label>
                      <p className="text-sm text-gray-300 leading-relaxed mt-2">
                        We will use this email to send you relevant updates about the mission and
                        contact you for any reward tiers you are eligible for. Thank you for
                        contributing!
                      </p>
                    </div>
                    <input
                      id="contribution-contributor-email-onramp"
                      type="email"
                      autoComplete="email"
                      required
                      className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white placeholder-gray-500 hover:bg-black/40 hover:border-white/20 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30"
                      placeholder="you@example.com"
                      value={contributorEmail}
                      onChange={(e) => {
                        const v = e.target.value
                        setContributorEmail(v)
                        if (!v.trim() && newsletterOptIn) setNewsletterOptIn(false)
                      }}
                    />
                    <ConditionCheckbox
                      id="contribution-newsletter-checkbox-onramp"
                      label={newsletterCheckboxLabel}
                      agreedToCondition={newsletterOptIn}
                      setAgreedToCondition={setNewsletterOptIn}
                      disabled={!isValidContributorEmail(contributorEmail.trim())}
                    />
                  </div>

                  {/* Terms Checkbox - Required before onramp */}
                  <div className="bg-gradient-to-r from-slate-800/30 to-slate-900/40 backdrop-blur-sm rounded-xl p-3 sm:p-5 border border-white/10 flex flex-col gap-3">
                    <div>
                      <p className="text-gray-300 font-medium text-sm uppercase tracking-wider">
                        Terms and Conditions{' '}
                        <span className="text-red-400 normal-case font-semibold">
                          (required)
                        </span>
                      </p>
                    </div>
                    <MissionRefundNotice refundPeriod={refundPeriod} isOverviewMission={isOverviewMission} />
                    <MissionTokenNotice />
                    <ConditionCheckbox
                      id="pre-contribution-terms-checkbox"
                      label={contributionTermsCheckboxLabel}
                      agreedToCondition={agreedToCondition}
                      setAgreedToCondition={setAgreedToCondition}
                    />
                  </div>

                  {usdInput &&
                    ethDeficit > 0 &&
                    agreedToCondition &&
                    isValidContributorEmail(contributorEmail.trim()) && (
                    <FundOnramp
                      fullWidth
                      address={address || ''}
                      selectedChain={onrampFundingChain}
                      ethAmount={adjustedEthDeficit}
                      context={contributionContext}
                      isWaitingForGasEstimate={isLoadingGasEstimate}
                      onCoinbaseQuoteCalculated={handleCoinbaseQuote}
                      onCoinbaseBeforeNavigate={saveOnrampForm}
                      onMoonPayBeforeOpen={prize ? saveOnrampForm : undefined}
                      moonPayReturnPath={prizeReturnPath}
                      coinbaseRedirectUrl={
                        prizeReturnPath
                          ? `${DEPLOYED_ORIGIN}${prizeReturnPath}&onrampSuccess=true#deprize-prize-pool`
                          : `${DEPLOYED_ORIGIN}/mission/${mission?.id}?onrampSuccess=true`
                      }
                      checkBalanceSufficient={async () => !!hasEnoughBalance}
                      refetchBalance={async () => {
                        await refetchNativeBalance()
                      }}
                      onBalanceSufficient={() => {
                        if (inAppAutoContributeRef.current) return
                        inAppAutoContributeRef.current = true
                        setAwaitingOnrampFunds(false)
                        void Promise.resolve(buyMissionToken()).finally(() => {
                          inAppAutoContributeRef.current = false
                        })
                      }}
                      onCoinbaseSuccessInApp={() => {
                        // In-app Apple Pay: poll for funds in place and
                        // auto-submit the contribution as soon as they land.
                        setAwaitingOnrampFunds(true)
                      }}
                    />
                  )}

                  {usdInput &&
                    ethDeficit <= 0 &&
                    agreedToCondition &&
                    isValidContributorEmail(contributorEmail.trim()) && (
                    <div className="bg-blue-500/10 backdrop-blur-sm border border-blue-500/30 rounded-xl p-4">
                      <p className="text-blue-200 text-sm">
                        Calculating how much ETH you need to add. This usually takes a few
                        seconds — if nothing appears, refresh the page and try again.
                      </p>
                    </div>
                  )}

                  {/* Show warning if checkbox not agreed */}
                  {usdInput && ethDeficit > 0 && !agreedToCondition && (
                    <div className="bg-orange-500/10 backdrop-blur-sm border border-orange-500/30 rounded-xl p-4">
                      <p className="text-orange-300 text-sm">
                        Please agree to the terms above to continue with your purchase.
                      </p>
                    </div>
                  )}

                  {usdInput &&
                    ethDeficit > 0 &&
                    agreedToCondition &&
                    !isValidContributorEmail(contributorEmail.trim()) && (
                      <div className="bg-orange-500/10 backdrop-blur-sm border border-orange-500/30 rounded-xl p-4">
                        <p className="text-orange-300 text-sm">
                          Please enter a valid email address to continue with your purchase.
                        </p>
                      </div>
                    )}

                  <button
                    type="button"
                    className="w-full bg-gradient-to-r from-slate-800/60 to-slate-700/50 backdrop-blur-sm border border-white/10 hover:border-white/20 hover:from-slate-700/60 hover:to-slate-600/50 text-white py-4 px-6 rounded-xl font-medium transition-all duration-300"
                    onClick={handleModalClose}
                  >
                    Close
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
