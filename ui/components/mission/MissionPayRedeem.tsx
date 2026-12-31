import JBV5MultiTerminal from 'const/abis/JBV5MultiTerminal.json'
import { DEFAULT_CHAIN_V5, JB_NATIVE_TOKEN_ADDRESS } from 'const/config'
import { reachedContributorTier } from 'const/missionContributorTiers'
import { getMissionTokenSymbol } from 'const/missionMilestones'
import { JBRuleset } from 'juice-sdk-core'
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction, simulateTransaction } from 'thirdweb'
import { TransactionReceipt } from 'thirdweb/dist/types/transaction/types'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { calculateTokensFromPayment } from '@/lib/juicebox/tokenCalculations'
import { useMissionParticipantVolume } from '@/lib/juicebox/useMissionParticipantVolume'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { formatContributionOutput } from '@/lib/mission'
import { computeContributionMaxUsd } from '@/lib/mission/computeContributionMaxUsd'
import {
  CONTRIBUTE_PAYMENT_HINT,
  CONTRIBUTE_SIGN_IN_LABEL,
  contributeOpenButtonLabel,
  hasPositiveContributionUsd,
  parseContributionUsd,
} from '@/lib/mission/contributionAmount'
import { formatEthFiveSigFigs } from '@/lib/mission/formatEthFiveSigFigs'
import {
  refundButtonLabel,
  refundMinimumWei,
  refundTokenAmount,
  type RefundQuote,
  type RefundQuoteStatus,
} from '@/lib/mission/refundQuote'
import type { FundingChainBalanceEntry } from '@/lib/mission/useMissionDefaultFundingChain'
import useMissionFundingStage from '@/lib/mission/useMissionFundingStage'
import type { Chain } from '@/lib/rpc/chains'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import useRead from '@/lib/thirdweb/hooks/useRead'
import useWatchTokenBalance from '@/lib/tokens/hooks/useWatchTokenBalance'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { formatUnits } from 'ethers/lib/utils'
import home from '@/components/home/citizen/CitizenHome.module.css'
import MissionTokenSwapV4 from '@/components/uniswap/MissionTokenSwapV4'
import Modal from '../layout/Modal'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import MissionTokenExchangeRates from './MissionTokenExchangeRates'
import styles from './Mission.module.css'

/**
 * User holds more ETH on the recommended funding chain than on the chain their wallet is using
 * (mission-chain RPC balance when on Ethereum/Base/Arbitrum; otherwise live native balance).
 */
function getRichestVersusConnectedWallet(args: {
  fundingPickReady: boolean
  fundingChainBalances: FundingChainBalanceEntry[] | null
  recommendedFundingChain: Chain | null
  walletChainId: number | undefined
  nativeBalanceWei: bigint | undefined
}): { richestWei: bigint; richestEthFormatted: string; richestChain: Chain } | null {
  const {
    fundingPickReady,
    fundingChainBalances,
    recommendedFundingChain,
    walletChainId,
    nativeBalanceWei,
  } = args
  if (!fundingPickReady || !fundingChainBalances?.length || !recommendedFundingChain) return null
  if (walletChainId == null) return null

  const recEntry = fundingChainBalances.find((e) => e.chain.id === recommendedFundingChain.id)
  if (!recEntry) return null
  const recommendedWei = recEntry.wei

  const walletEntry = fundingChainBalances.find((e) => e.chain.id === walletChainId)
  if (walletEntry) {
    if (recommendedWei <= walletEntry.wei) return null
  } else {
    if (nativeBalanceWei == null) return null
    if (recommendedWei <= nativeBalanceWei) return null
  }

  return {
    richestWei: recommendedWei,
    richestEthFormatted: formatUnits(recommendedWei.toString(), 18),
    richestChain: recommendedFundingChain,
  }
}

function formatContributedEth(eth: number): string {
  if (!Number.isFinite(eth) || eth <= 0) return '0'
  if (eth < 0.0001) return eth.toPrecision(4)
  return eth.toLocaleString('en-US', { maximumFractionDigits: 6 })
}

function formatRefundEth(refundWei: bigint): string {
  const eth = Number(formatUnits(refundWei.toString(), 18))
  if (eth > 0 && eth < 0.0001) return '<0.0001'
  return eth.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
}

function MissionPayRedeemContent({
  mission,
  token,
  output,
  redeem,
  onOpenModal,
  tokenBalance,
  jbTokenBalance,
  stage,
  deadline,
  tokenCredit,
  claimTokenCredit,
  handleUsdInputChange,
  calculateEthAmount,
  formatTokenAmount,
  refundWei,
  refundStatus,
  onRetryRefundQuote,
  isLoadingEthUsdPrice,
  isLoadingBalances,
  usdInput,
  address,
  contributedEthWei,
  isLoadingContributedEth,
  ethUsdPrice,
  applyMaxContribution,
  contributionBalanceEth,
  contributionBalanceChain,
  isQuoteLoading = false,
  ruleset,
}: any) {
  const resolvedSymbol = getMissionTokenSymbol(mission?.id, token?.tokenSymbol)
  const isRefundable = Number(stage) === 3
  const deadlineHasPassed = deadline ? deadline < Date.now() : false
  const shouldShowSwapOnly = deadlineHasPassed && Number(stage) === 2
  const contributedEth = contributedEthWei != null ? Number(contributedEthWei) / 1e18 : 0
  const showContributedRow = Boolean(address) && (isLoadingContributedEth || contributedEth > 1e-12)
  const contributedUsdApprox =
    ethUsdPrice && contributedEth > 0 ? contributedEth * ethUsdPrice : null

  const hasTokensToRedeem = useMemo(() => {
    try {
      const zero = BigInt(0)
      const jbBalanceBigInt =
        jbTokenBalance === undefined || jbTokenBalance === null
          ? zero
          : typeof jbTokenBalance === 'bigint'
          ? jbTokenBalance
          : BigInt(jbTokenBalance)

      const tokenCreditBigInt =
        tokenCredit === undefined || tokenCredit === null
          ? zero
          : typeof tokenCredit === 'bigint'
          ? tokenCredit
          : BigInt(tokenCredit)

      return jbBalanceBigInt > zero || tokenCreditBigInt > zero
    } catch {
      return false
    }
  }, [jbTokenBalance, tokenCredit])

  if (isRefundable && !hasTokensToRedeem && (!tokenBalance || tokenBalance <= 0)) {
    return null
  }

  const symbolText = resolvedSymbol ? `$${resolvedSymbol}` : 'tokens'
  const ethAmount = calculateEthAmount()
  const tier = reachedContributorTier(mission?.id, parseContributionUsd(usdInput))
  const balanceEth = Number(contributionBalanceEth)
  const hasBalance =
    contributionBalanceEth != null && Number.isFinite(balanceEth) && balanceEth >= 0
  const tokenName = (token?.tokenName || '').trim()
  const showTokenName =
    tokenName !== '' && tokenName.toLowerCase() !== (resolvedSymbol || '').trim().toLowerCase()

  return (
    <div id="mission-pay-redeem-container" className={styles.panel}>
      {shouldShowSwapOnly ? (
        <MissionTokenSwapV4 token={token} />
      ) : (
        !isRefundable && (
          <div id="mission-pay-container" className={styles.form}>
            <div>
              <label htmlFor="usd-contribution-input" className={styles.label}>
                Enter contribution amount
              </label>
              <div className={styles.amountBox}>
                <label htmlFor="usd-contribution-input" className={styles.amountRow}>
                  <span aria-hidden>$</span>
                  <input
                    id="usd-contribution-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-label="Contribution amount in USD"
                    value={usdInput}
                    onChange={handleUsdInputChange}
                    placeholder="Amount"
                    maxLength={15}
                  />
                  <span className={styles.unit} aria-hidden>
                    USD
                  </span>
                </label>
                <p className={styles.conversion}>
                  {!hasPositiveContributionUsd(usdInput)
                    ? 'Enter an amount to see ETH'
                    : ethAmount
                    ? `≈ ${ethAmount} ETH`
                    : 'Calculating ETH…'}
                </p>
              </div>
            </div>

            {/* Keep in sync with MissionContributeModal. */}
            <div className={styles.presets} role="group" aria-label="Suggested amounts">
              {[10, 100, 1000, 10000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={parseContributionUsd(usdInput) === preset}
                  className={styles.preset}
                  onClick={() => {
                    handleUsdInputChange({
                      target: { value: String(preset) },
                    } as React.ChangeEvent<HTMLInputElement>)
                  }}
                >
                  ${preset.toLocaleString('en-US')}
                </button>
              ))}
            </div>

            {address && (
              <div className={styles.line}>
                <p>
                  Balance:{' '}
                  <strong>
                    {hasBalance ? `${formatEthFiveSigFigs(balanceEth)} ETH` : '\u2014'}
                  </strong>
                  {hasBalance &&
                    balanceEth > 0 &&
                    ethUsdPrice > 0 &&
                    ` (~$${(balanceEth * ethUsdPrice).toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                      minimumFractionDigits: 2,
                    })})`}
                  {contributionBalanceChain?.name &&
                    ` on ${contributionBalanceChain.name.replace(' One', '')}`}
                </p>
                <button
                  type="button"
                  className={styles.small}
                  onClick={applyMaxContribution}
                  disabled={
                    !address ||
                    contributionBalanceEth == null ||
                    !Number.isFinite(Number(contributionBalanceEth)) ||
                    Number(contributionBalanceEth) <= 0 ||
                    !ethUsdPrice ||
                    isLoadingEthUsdPrice
                  }
                >
                  Use max
                </button>
              </div>
            )}

            <div className={styles.receive}>
              <div className={styles.line}>
                <p>You receive</p>
                <p
                  className={styles.output}
                  role="status"
                  aria-live="polite"
                  aria-label={
                    isQuoteLoading
                      ? `Calculating ${resolvedSymbol || 'tokens'} quote`
                      : `${resolvedSymbol || 'tokens'}: ${formatContributionOutput(output)}`
                  }
                >
                  {isQuoteLoading ? (
                    // A slow price must not read as "your contribution buys 0 tokens".
                    <span className={styles.unit}>Calculating…</span>
                  ) : (
                    <>
                      <span id="token-output">{formatContributionOutput(output)}</span>{' '}
                      <span className={styles.unit}>{symbolText}</span>
                    </>
                  )}
                </p>
              </div>
              {showTokenName && (
                <p className={styles.line}>
                  <span>Token</span>
                  <span>{tokenName}</span>
                </p>
              )}
              {tier && (
                <p className={styles.perk}>
                  <strong>{tier.title}:</strong> {tier.description}
                </p>
              )}
            </div>

            <div>
              <PrivyWeb3Button
                label={contributeOpenButtonLabel(usdInput)}
                signInLabel={
                  hasPositiveContributionUsd(usdInput) ? CONTRIBUTE_SIGN_IN_LABEL : undefined
                }
                id="open-contribute-modal"
                noGradient
                noPadding
                className={`${home.button} ${styles.action}`}
                action={() => onOpenModal?.(usdInput)}
                isDisabled={!hasPositiveContributionUsd(usdInput)}
              />
              <p className={styles.hint}>{CONTRIBUTE_PAYMENT_HINT}</p>
            </div>

            {resolvedSymbol && +tokenCredit?.toString() > 0 && (
              <PrivyWeb3Button
                requiredChain={DEFAULT_CHAIN_V5}
                id="claim-button"
                label={`Claim ${formatTokenAmount(
                  tokenCredit.toString() / 1e18,
                  0
                )} $${resolvedSymbol}`}
                noGradient
                noPadding
                className={`${home.ghost} ${styles.secondary}`}
                action={claimTokenCredit}
              />
            )}
          </div>
        )
      )}

      {(token?.tokenSupply > 0 || tokenBalance > 0 || isRefundable || showContributedRow) && (
        <div id="mission-token-section" className={styles.holdings}>
          {showContributedRow && (
            <p className={styles.line}>
              <span>You contributed</span>
              {isLoadingContributedEth ? (
                <span role="status">Loading…</span>
              ) : (
                <strong>
                  {formatContributedEth(contributedEth)} ETH
                  {contributedUsdApprox != null &&
                    contributedUsdApprox > 0 &&
                    ` (~$${contributedUsdApprox.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                      minimumFractionDigits: 2,
                    })})`}
                </strong>
              )}
            </p>
          )}
          {tokenBalance > 0 && (
            <p className={styles.line}>
              <span>Your balance</span>
              <strong>
                {formatTokenAmount(tokenBalance, 2)} {symbolText}
                {token?.tokenSupply > 0 &&
                  ` (${((tokenBalance / (+token?.tokenSupply.toString() / 1e18)) * 100).toFixed(
                    1
                  )}% of supply)`}
              </strong>
            </p>
          )}
          {token?.tokenSupply > 0 && !isRefundable && (
            <>
              <p className={styles.line}>
                <span>Supply</span>
                <strong>
                  {formatTokenAmount(+token?.tokenSupply.toString() / 1e18, 2)} {symbolText}
                </strong>
              </p>
              {!shouldShowSwapOnly && (
                <MissionTokenExchangeRates tokenSymbol={resolvedSymbol ?? ''} ruleset={ruleset} />
              )}
            </>
          )}

          {isRefundable && (
            <div className={styles.refund}>
              {hasTokensToRedeem ? (
                <>
                  <PrivyWeb3Button
                    requiredChain={DEFAULT_CHAIN_V5}
                    id="redeem-button"
                    noGradient
                    noPadding
                    className={`${home.button} ${styles.action}`}
                    label={refundButtonLabel(refundStatus, formatRefundEth(refundWei))}
                    actionDisabled={refundStatus !== 'ready'}
                    action={redeem}
                  />
                  {refundStatus === 'unavailable' ? (
                    <p className={styles.hint} role="status">
                      We could not confirm a refund amount yet. Your tokens have not been
                      touched.{' '}
                      <button type="button" className="underline" onClick={onRetryRefundQuote}>
                        Check again
                      </button>
                    </p>
                  ) : (
                    <p className={styles.hint}>
                      This mission did not reach its funding goal. You can claim your refund here.
                    </p>
                  )}
                </>
              ) : address && isLoadingBalances ? (
                <p role="status">Checking your tokens…</p>
              ) : address ? (
                <p>You have no tokens to redeem for this mission.</p>
              ) : (
                <p>
                  This mission did not reach its funding goal. Sign in to check if you have tokens
                  to redeem.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export type MissionPayRedeemProps = {
  mission: any
  token: any
  teamNFT: any
  stage: any
  deadline: number
  usdInput: string
  setUsdInput: (usdInput: string) => void
  onlyModal?: boolean
  primaryTerminalAddress: string
  jbControllerContract?: any
  jbTokensContract?: any
  forwardClient?: any
  refreshTotalFunding?: () => void
  ruleset: JBRuleset
  onOpenModal?: (usdInput: string) => void | Promise<void>
  onlyButton?: boolean
  visibleButton?: boolean
  buttonMode?: 'fixed' | 'standard'
  buttonClassName?: string
  /** Mission page: compare ETH on funding chains via RPC (no wallet switch). */
  fundingCompareEnabled?: boolean
  fundingPickReady?: boolean
  fundingChainBalances?: FundingChainBalanceEntry[] | null
  recommendedFundingChain?: Chain | null
  /** For the lone button: what to do when no amount is typed yet, instead of
   *  leaving a dead "Enter an amount" button next to no field. */
  onNeedAmount?: () => void
}

function MissionPayRedeemComponent({
  mission,
  token,
  teamNFT,
  stage,
  deadline,
  onlyModal = false,
  primaryTerminalAddress,
  jbControllerContract,
  jbTokensContract,
  forwardClient,
  refreshTotalFunding,
  ruleset,
  onOpenModal,
  usdInput,
  setUsdInput,
  onlyButton = false,
  visibleButton = true,
  buttonMode = 'standard',
  buttonClassName = '',
  fundingCompareEnabled = false,
  fundingPickReady = false,
  fundingChainBalances = null,
  recommendedFundingChain = null,
  onNeedAmount,
}: MissionPayRedeemProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const defaultChainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const chainSlug = getChainSlug(selectedChain)

  const account = useActiveAccount()
  const address = account?.address

  const { nativeBalance, nativeBalanceWei, walletChain: nativeBalanceChain } = useNativeBalance()
  /** Slug for the chain the wallet is actually on (matches `nativeBalance`). */
  const walletConnectedChainSlug = nativeBalanceChain ? getChainSlug(nativeBalanceChain) : chainSlug

  const richestVersusWallet = useMemo(
    () =>
      getRichestVersusConnectedWallet({
        fundingPickReady,
        fundingChainBalances,
        recommendedFundingChain,
        walletChainId: nativeBalanceChain?.id,
        nativeBalanceWei,
      }),
    [
      fundingPickReady,
      fundingChainBalances,
      recommendedFundingChain,
      nativeBalanceChain?.id,
      nativeBalanceWei,
    ]
  )

  const contributionBalance = useMemo(() => {
    if (!address) {
      return { eth: undefined as number | undefined, chain: undefined as Chain | undefined }
    }
    if (fundingCompareEnabled && richestVersusWallet) {
      return {
        eth: parseFloat(richestVersusWallet.richestEthFormatted),
        chain: richestVersusWallet.richestChain,
      }
    }
    return { eth: nativeBalance ?? undefined, chain: nativeBalanceChain }
  }, [address, fundingCompareEnabled, richestVersusWallet, nativeBalance, nativeBalanceChain])

  const requestOpenContributeModal = useCallback(
    async (usd: string) => {
      await onOpenModal?.(usd)
    },
    [onOpenModal]
  )

  const [input, setInput] = useState('')
  const [output, setOutput] = useState(0)
  const [refundQuote, setRefundQuote] = useState<RefundQuote | null>(null)
  const [isLoadingRedeemAmount, setIsLoadingRedeemAmount] = useState(true)

  const { data: ethUsdPrice, isLoading: isLoadingEthUsdPrice } = useETHPrice(1, 'ETH_TO_USD')

  const { volumeWei: contributedEthWei, isLoading: isLoadingContributedEth } =
    useMissionParticipantVolume(mission?.projectId, address)

  const currentStage = useMissionFundingStage(
    mission?.id,
    mission?.projectId,
    primaryTerminalAddress
  )

  // Prefer the re-open-aware live stage from `useMissionFundingStage`; only
  // fall back to the SSR-supplied `stage` while `currentStage` is still
  // loading. `useMissionData.refreshStage` doesn't consult the active
  // ruleset's dataHook unless `MissionCreator.stage()` is 4, so on a
  // re-opened mission whose original hook still reports stage 3 (refund),
  // the raw `stage` prop would drive refund UI and hide contribute even
  // though a fresh fundraising ruleset is live.
  const effectiveStage = currentStage ?? stage

  const primaryTerminalContract = useContract({
    address: primaryTerminalAddress,
    chain: DEFAULT_CHAIN_V5,
    abi: JBV5MultiTerminal.abi as any,
    forwardClient,
  })

  const tokenBalance = useWatchTokenBalance(
    DEFAULT_CHAIN_V5,
    token?.tokenAddress || JB_NATIVE_TOKEN_ADDRESS
  )

  const [tokenBalanceRefresh, setTokenBalanceRefresh] = useState(0)

  const { data: tokenCredit, isLoading: isLoadingTokenCredit } = useRead({
    contract: jbTokensContract,
    method: 'creditBalanceOf' as string,
    params: [address, mission?.projectId],
    deps: [tokenBalanceRefresh],
  })

  const { data: jbTokenBalance, isLoading: isLoadingJbTokenBalance } = useRead({
    contract: jbTokensContract,
    method: 'totalBalanceOf' as string,
    params: [address, mission?.projectId],
    deps: [tokenBalanceRefresh],
  })

  const isLoadingBalances = isLoadingTokenCredit || isLoadingJbTokenBalance

  const refreshTokenBalances = useCallback(() => {
    setTokenBalanceRefresh((prev) => prev + 1)
  }, [])

  const refreshMissionData = useCallback(() => {
    refreshTotalFunding?.()
    refreshTokenBalances()
  }, [refreshTotalFunding, refreshTokenBalances])

  // Calculate ETH amount from USD for display
  const calculateEthAmount = useCallback(() => {
    if (!hasPositiveContributionUsd(usdInput)) return ''
    const numericValue = usdInput.replace(/,/g, '')

    if (isLoadingEthUsdPrice || !ethUsdPrice) return
    const eth = Number(numericValue) / ethUsdPrice
    return formatEthFiveSigFigs(eth)
  }, [usdInput, ethUsdPrice, isLoadingEthUsdPrice])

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

  const applyMaxContribution = useCallback(() => {
    if (!ethUsdPrice || contributionBalance.eth == null || !address) return
    const balanceEth = Number(contributionBalance.eth)
    const chainForMax = contributionBalance.chain ?? nativeBalanceChain
    const maxUsd = computeContributionMaxUsd({
      balanceEth,
      selectedChainId: chainForMax?.id ?? selectedChain?.id ?? 0,
      chainSlug: chainForMax ? getChainSlug(chainForMax) : walletConnectedChainSlug,
      defaultChainSlug,
      ethUsdPrice,
    })
    if (maxUsd == null || maxUsd <= 0) return

    // Enforce the same constraints as the USD input:
    // - At most 7 integer digits
    // - At most 15 total characters (input maxLength)
    const MAX_INTEGER_DIGITS = 7
    const MAX_TOTAL_LENGTH = 15

    // Numeric cap to 7 integer digits (e.g. 9,999,999.99)
    const maxAllowedNumeric = Number(`${'9'.repeat(MAX_INTEGER_DIGITS)}.99`)
    const clampedUsd = Math.min(maxUsd, maxAllowedNumeric)

    // Format to two decimals and apply comma formatting
    let formatted = formatInputWithCommas(clampedUsd.toFixed(2))

    // Ensure we don't exceed the input's maxLength
    if (formatted.length > MAX_TOTAL_LENGTH) {
      formatted = formatted.slice(0, MAX_TOTAL_LENGTH)
    }

    setUsdInput(formatted)
  }, [
    ethUsdPrice,
    contributionBalance.eth,
    contributionBalance.chain,
    address,
    walletConnectedChainSlug,
    nativeBalanceChain,
    selectedChain?.id,
    defaultChainSlug,
    formatInputWithCommas,
    setUsdInput,
  ])

  // Format token amount with commas
  const formatTokenAmount = useCallback((value: number, decimals: number = 2) => {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  }, [])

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
    [setInput, setUsdInput, formatInputWithCommas]
  )

  // Helper function to safely convert a number to wei (BigInt)
  const toWei = (value: number): bigint => {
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
  }

  const getQuote = useCallback(async () => {
    try {
      const inputValue = parseFloat(input) || 0
      if (inputValue <= 0) {
        setOutput(0)
        return
      }

      if (!ruleset || !ruleset[0] || !ruleset[1]) {
        console.warn('Ruleset not ready for quote calculation')
        return
      }

      const tokensReceived = calculateTokensFromPayment(toWei(inputValue), ruleset)
      setOutput(+tokensReceived)
    } catch (error) {
      console.error('Error calculating quote:', error)
      setOutput(0)
    }
  }, [input, ruleset])

  const refundTokens = useMemo(
    () => refundTokenAmount(jbTokenBalance, tokenCredit),
    [jbTokenBalance, tokenCredit]
  )
  const refundMinimum = refundMinimumWei(refundQuote, address, refundTokens)
  const refundStatus: RefundQuoteStatus = isLoadingRedeemAmount
    ? 'loading'
    : refundMinimum === null
    ? 'unavailable'
    : 'ready'

  const getRedeemQuote = useCallback(async () => {
    if (!address) return
    if (!primaryTerminalContract) {
      console.error('Primary terminal contract not initialized')
      return
    }
    if (refundTokens <= 0n) return
    if (Number(effectiveStage) !== 3) {
      setRefundQuote(null)
      setIsLoadingRedeemAmount(false)
      return
    }

    setIsLoadingRedeemAmount(true)
    try {
      const transaction = prepareContractCall({
        contract: primaryTerminalContract,
        method: 'cashOutTokensOf' as string,
        params: [
          address,
          mission?.projectId,
          refundTokens,
          JB_NATIVE_TOKEN_ADDRESS,
          0,
          address,
          '',
        ],
      })

      const result = await simulateTransaction({
        transaction,
        account,
      })
      setRefundQuote({
        owner: address,
        tokenAmount: refundTokens,
        refundWei: BigInt(result.toString()),
      })
    } catch (error) {
      console.error('Error getting redeem quote:', error)
      setRefundQuote(null)
    } finally {
      setIsLoadingRedeemAmount(false)
    }
  }, [
    primaryTerminalContract,
    address,
    mission?.projectId,
    refundTokens,
    account,
    effectiveStage,
  ])

  //Redeem (stage 3 refund) all mission tokens for the connected wallet
  const redeemMissionToken = useCallback(async () => {
    if (!account || !address) {
      console.error('No account or address available')
      return
    }
    if (!primaryTerminalContract) {
      console.error('Primary terminal contract not initialized')
      return
    }

    if (refundTokens <= 0n) {
      toast.error('You have no tokens to redeem.', {
        style: toastStyle,
      })
      return
    }

    // Cashing out burns the tokens even when no ETH comes back, so never send
    // it without a refund amount confirmed for this wallet and balance.
    const minAmountWei = refundMinimumWei(refundQuote, address, refundTokens)
    if (minAmountWei === null) {
      toast.error('We could not confirm your refund amount. Nothing was sent. Please try again.', {
        style: toastStyle,
      })
      return
    }

    try {
      const transaction = prepareContractCall({
        contract: primaryTerminalContract,
        method: 'cashOutTokensOf' as string,
        params: [
          address,
          mission?.projectId,
          refundTokens,
          JB_NATIVE_TOKEN_ADDRESS,
          minAmountWei,
          address,
          '',
        ],
        gas: BigInt(500000),
      })

      assertTxSucceeded(await sendAndConfirmTransaction({ transaction, account }))

      toast.success('Tokens redeemed successfully!', {
        style: toastStyle,
      })
      refreshMissionData()
    } catch (error: any) {
      console.error('Error redeeming tokens:', error)
      if (error.message.includes('Project funding deadline has not passed.')) {
        toast.error('Mission funding deadline has not passed. Refunds are disabled.', {
          style: toastStyle,
        })
      } else {
        toast.error('Failed to redeem tokens.', {
          style: toastStyle,
        })
      }
    }
  }, [
    account,
    primaryTerminalContract,
    address,
    mission?.projectId,
    refreshMissionData,
    refundTokens,
    refundQuote,
  ])

  //Claim all token credit for the connected wallet
  const claimTokenCredit = useCallback(async () => {
    if (!account || !address) {
      console.error('No account or address available')
      return
    }

    if (tokenCredit <= 0) {
      toast.error('You have no token credit to claim.', {
        style: toastStyle,
      })
      return
    }

    try {
      const transaction = prepareContractCall({
        contract: jbControllerContract,
        method: 'claimTokensFor' as string,
        params: [address, mission?.projectId, tokenCredit, address],
        gas: BigInt(500000),
      })

      assertTxSucceeded(await sendAndConfirmTransaction({ transaction, account }))

      toast.success('Token credit claimed successfully!', {
        style: toastStyle,
      })
      refreshMissionData()
    } catch (error) {
      console.error('Error claiming token credit:', error)
      toast.error('Failed to claim token credit.', {
        style: toastStyle,
      })
    }
  }, [account, address, jbControllerContract, mission?.projectId, tokenCredit, refreshMissionData])

  useEffect(() => {
    if (parseFloat(input) > 0 && ruleset && ruleset[0] && ruleset[1]) {
      getQuote()
    } else if (input === '0' || input === '') {
      setOutput(0)
    }
  }, [input, getQuote, ruleset])

  useEffect(() => {
    if (usdInput && ethUsdPrice) {
      const finalNumericValue = usdInput.replace(/,/g, '')
      if (!isNaN(Number(finalNumericValue))) {
        setInput((Number(finalNumericValue) / ethUsdPrice).toFixed(6))
      }
    }
  }, [usdInput, ethUsdPrice])

  /**
   * Whether the "You receive" quote is genuinely waiting on something the
   * user can't influence (ETH/USD price still loading, ruleset not loaded
   * yet, or USD typed but ETH input not yet derived). When true we render
   * a spinner instead of "0" so users understand the calc isn't broken —
   * historically a transient Etherscan failure would leave `ethUsdPrice`
   * at 0, the input gating would skip, and the user would just see "0
   * $OVERVIEW" with no signal that anything was wrong.
   */
  const cleanUsdInput = typeof usdInput === 'string' ? usdInput.replace(/,/g, '') : ''
  const numericUsdInput = parseFloat(cleanUsdInput)
  const userTypedAmount = Number.isFinite(numericUsdInput) && numericUsdInput > 0
  const ruleSetReady = !!(ruleset && ruleset[0] && ruleset[1])
  const isQuoteLoading =
    userTypedAmount &&
    output === 0 &&
    (isLoadingEthUsdPrice || !ethUsdPrice || !ruleSetReady || parseFloat(input) <= 0)

  useEffect(() => {
    if (Number(effectiveStage) === 3 && refundTokens > 0n) {
      getRedeemQuote()
    } else {
      setRefundQuote(null)
      setIsLoadingRedeemAmount(false)
    }
  }, [refundTokens, effectiveStage, getRedeemQuote])

  if (Number(effectiveStage) === 4) return null

  if (onlyModal) return null

  if (onlyButton) {
    if (Number(effectiveStage) === 3) return null

    const hasAmount = hasPositiveContributionUsd(usdInput)
    const button =
      !hasAmount && onNeedAmount ? (
        <button
          type="button"
          className={`${home.button} ${styles.action} ${buttonClassName}`}
          onClick={onNeedAmount}
        >
          Contribute
        </button>
      ) : (
        <PrivyWeb3Button
          label={contributeOpenButtonLabel(usdInput)}
          signInLabel={hasAmount ? CONTRIBUTE_SIGN_IN_LABEL : undefined}
          id="open-contribute-modal"
          noGradient
          noPadding
          className={`${home.button} ${styles.action} ${buttonClassName}`}
          action={() => requestOpenContributeModal(usdInput)}
          isDisabled={!hasAmount}
        />
      )

    if (buttonMode === 'standard') {
      return <div className={visibleButton ? '' : 'hidden'}>{button}</div>
    }

    return (
      <Modal
        id="fixed-contribute-button"
        setEnabled={() => {}}
        showCloseButton={false}
        showToaster={false}
        className={`${home.root} ${
          styles.stickyBar
        } fixed bottom-0 left-0 z-[100] transition-opacity duration-300 ${
          visibleButton ? 'opacity-100' : 'opacity-0 pointer-events-none invisible'
        }`}
      >
        {button}
      </Modal>
    )
  }

  return (
    <MissionPayRedeemContent
      mission={mission}
      token={token}
      output={output}
      redeem={redeemMissionToken}
      onOpenModal={requestOpenContributeModal}
      tokenBalance={tokenBalance}
      jbTokenBalance={jbTokenBalance}
      tokenCredit={tokenCredit !== undefined ? tokenCredit : 0}
      claimTokenCredit={claimTokenCredit}
      stage={effectiveStage}
      deadline={deadline}
      handleUsdInputChange={handleUsdInputChange}
      calculateEthAmount={calculateEthAmount}
      formatTokenAmount={formatTokenAmount}
      refundWei={refundQuote?.refundWei ?? 0n}
      refundStatus={refundStatus}
      onRetryRefundQuote={getRedeemQuote}
      isLoadingEthUsdPrice={isLoadingEthUsdPrice}
      isLoadingBalances={isLoadingBalances}
      usdInput={usdInput}
      address={address}
      contributedEthWei={contributedEthWei}
      isLoadingContributedEth={isLoadingContributedEth}
      ethUsdPrice={ethUsdPrice}
      applyMaxContribution={applyMaxContribution}
      contributionBalanceEth={contributionBalance.eth}
      contributionBalanceChain={contributionBalance.chain}
      isQuoteLoading={isQuoteLoading}
      ruleset={ruleset}
    />
  )
}

export default MissionPayRedeemComponent
