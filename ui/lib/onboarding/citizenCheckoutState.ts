export type DiscountQuote = {
  discountBps: number
  fullPriceWei: string
  dueWei: string
  payTo: string
}

export type SavedDiscountPayment = {
  token?: string
  txHash: string
  dueWei: string
  address: string
}

export type UnresolvedCheckoutPaymentKind =
  | 'discount_activation_failed'
  | 'tx_submitted_unverified'

export type UnresolvedCheckoutPaymentMode = 'discount' | 'direct' | 'cross_chain' | 'free'

export type UnresolvedCheckoutPayment = {
  kind: UnresolvedCheckoutPaymentKind
  mode: UnresolvedCheckoutPaymentMode
  address: string
  txHash?: string
  chainId?: number
  chainName?: string
  token?: string
  dueWei?: string
  imageUri?: string
  errorMessage?: string
  submittedAt: number
}

export type CheckoutProgressStepId =
  | 'checking_payment'
  | 'payment_received'
  | 'activating_membership'
  | 'complete'

export type CheckoutProgressSubstate =
  | 'checking_balance'
  | 'verifying_invite'
  | 'preparing_profile'
  | 'confirming_payment'
  | 'payment_confirmed'
  | 'sponsored_verified'
  | 'activating_direct'
  | 'activating_cross_chain'
  | 'activating_sponsored'
  | 'resuming_activation'
  | 'checking_status'
  | 'recovery_discount_activation'
  | 'recovery_unverified_tx'
  | 'complete'

export type CheckoutProgressView = {
  step: CheckoutProgressStepId
  substate: CheckoutProgressSubstate
  isRecovery: boolean
  headline: string
  whatIsHappening: string
  actionRequired: string
  userMustAct: boolean
  safeToLeave: boolean
  safeToLeaveDetail: string
  blocksRepayment: boolean
  txHash?: string
  explorerUrl?: string
  errorMessage?: string
}

export const CHECKOUT_PROGRESS_STEPS: ReadonlyArray<{
  id: CheckoutProgressStepId
  label: string
}> = [
  { id: 'checking_payment', label: 'Checking payment' },
  { id: 'payment_received', label: 'Payment received' },
  { id: 'activating_membership', label: 'Activating membership' },
  { id: 'complete', label: "You're a Citizen" },
]

export const DISCOUNT_TRANSFER_GAS_UNITS = BigInt(50000)

export const UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY = 'CreateCitizen_unresolvedCheckoutPayment'

const EXPLORER_TX_BASE_BY_CHAIN_ID: Record<number, string> = {
  1: 'https://etherscan.io/tx/',
  8453: 'https://basescan.org/tx/',
  42161: 'https://arbiscan.io/tx/',
  11155111: 'https://sepolia.etherscan.io/tx/',
  421614: 'https://sepolia.arbiscan.io/tx/',
}

export function getExplorerTxUrl(chainId: number | undefined, txHash: string | undefined): string | undefined {
  if (!chainId || !txHash) return undefined
  const base = EXPLORER_TX_BASE_BY_CHAIN_ID[chainId]
  return base ? `${base}${txHash}` : undefined
}

export function shortenTxHash(txHash: string): string {
  if (txHash.length <= 14) return txHash
  return `${txHash.slice(0, 8)}...${txHash.slice(-6)}`
}

export function matchesSavedDiscountPayment(
  saved: SavedDiscountPayment | null | undefined,
  params: {
    token?: string
    address?: string
  }
): saved is SavedDiscountPayment {
  if (!saved || !params.address || !saved.txHash) return false
  return (
    saved.token === params.token &&
    saved.address.toLowerCase() === params.address.toLowerCase()
  )
}

export type EvaluateCheckoutBalanceInput = {
  balanceWei: bigint
  freeMint: boolean
  discountQuote?: Pick<DiscountQuote, 'dueWei'> | null
  hasSavedDiscountPayment?: boolean
  payWei?: bigint
  estimatedGas?: bigint
  effectiveGasPrice?: bigint
  isCrossChain?: boolean
  layerZeroTransferCostWei?: bigint
}

export type EvaluateCheckoutBalanceResult = {
  sufficient: boolean
  requiredWei: bigint
  shortfallWei: bigint
}

/**
 * Single source of truth for wallet balance sufficiency across both the
 * checkout button (`callMint`) and onramp polling (`checkBalanceSufficient`).
 *
 * - Free/sponsored mints require 0 wei.
 * - An already-confirmed saved discount payment requires 0 wei (never ask the
 *   user to fund or pay twice).
 * - Discounted mints check against `discountQuote.dueWei + transferGas`, NOT
 *   the full un-discounted renewal price.
 * - Standard paid mints check against `payWei + mintGas (+ LayerZero fee)` in
 *   exact wei to avoid floating-point drift.
 */
export function evaluateCheckoutBalance({
  balanceWei,
  freeMint,
  discountQuote,
  hasSavedDiscountPayment = false,
  payWei = BigInt(0),
  estimatedGas = BigInt(0),
  effectiveGasPrice = BigInt(0),
  isCrossChain = false,
  layerZeroTransferCostWei = BigInt(0),
}: EvaluateCheckoutBalanceInput): EvaluateCheckoutBalanceResult {
  const safeBalance = balanceWei > BigInt(0) ? balanceWei : BigInt(0)

  if (freeMint || hasSavedDiscountPayment) {
    return {
      sufficient: true,
      requiredWei: BigInt(0),
      shortfallWei: BigInt(0),
    }
  }

  let requiredWei: bigint
  if (discountQuote) {
    const dueWei = BigInt(discountQuote.dueWei)
    const transferGasWei =
      effectiveGasPrice > BigInt(0)
        ? effectiveGasPrice * DISCOUNT_TRANSFER_GAS_UNITS
        : BigInt(0)
    requiredWei = dueWei + transferGasWei
  } else {
    const mintGasWei =
      estimatedGas > BigInt(0) && effectiveGasPrice > BigInt(0)
        ? estimatedGas * effectiveGasPrice
        : BigInt(0)
    const bridgeFeeWei = isCrossChain ? layerZeroTransferCostWei : BigInt(0)
    requiredWei = payWei + mintGasWei + bridgeFeeWei
  }

  if (safeBalance >= requiredWei) {
    return {
      sufficient: true,
      requiredWei,
      shortfallWei: BigInt(0),
    }
  }

  return {
    sufficient: false,
    requiredWei,
    shortfallWei: requiredWei - safeBalance,
  }
}

export function shouldBlockRepayment(params: {
  isLoadingMint: boolean
  mintComplete: boolean
  unresolvedPayment: UnresolvedCheckoutPayment | null
}): boolean {
  return params.isLoadingMint || params.mintComplete || params.unresolvedPayment !== null
}

export function getCheckoutStepIndex(step: CheckoutProgressStepId): number {
  const idx = CHECKOUT_PROGRESS_STEPS.findIndex((item) => item.id === step)
  return idx === -1 ? 0 : idx
}

export type BuildCheckoutProgressViewInput = {
  substate: CheckoutProgressSubstate
  chainName?: string
  destinationChainName?: string
  txHash?: string
  chainId?: number
  errorMessage?: string
}

export function buildCheckoutProgressView({
  substate,
  chainName = 'Arbitrum',
  destinationChainName = 'Arbitrum',
  txHash,
  chainId,
  errorMessage,
}: BuildCheckoutProgressViewInput): CheckoutProgressView {
  const explorerUrl = getExplorerTxUrl(chainId, txHash)

  switch (substate) {
    case 'checking_balance':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Checking payment details',
        whatIsHappening: `Verifying your ${chainName} balance and current membership quote before sending anything.`,
        actionRequired: 'No action needed — this usually takes a few seconds.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Stay on this page while we verify your payment readiness.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'verifying_invite':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Verifying your sponsored invite',
        whatIsHappening: 'Confirming your invite eligibility so your membership activates at no cost.',
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Stay on this page while we start your activation.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'preparing_profile':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Preparing your Citizen record',
        whatIsHappening:
          'Uploading your Citizen portrait and profile details before requesting payment so you are not charged if upload fails.',
        actionRequired: 'No action needed right now.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Keep this page open until your payment is submitted.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'confirming_payment':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Confirming payment on-chain',
        whatIsHappening: `Submitting your membership payment on ${chainName} and waiting for on-chain confirmation.`,
        actionRequired: 'Approve the transaction if your wallet prompts you. Otherwise, no action needed.',
        userMustAct: true,
        safeToLeave: false,
        safeToLeaveDetail: 'Keep this page open until your payment confirms on-chain.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'payment_confirmed':
      return {
        step: 'payment_received',
        substate,
        isRecovery: false,
        headline: 'Payment received on-chain',
        whatIsHappening:
          'Your payment has been confirmed and recorded. You will not be charged again while we activate your membership.',
        actionRequired: 'No action needed — moving straight into activation.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment is already recorded on-chain, though staying opens your welcome screen automatically.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'sponsored_verified':
      return {
        step: 'payment_received',
        substate,
        isRecovery: false,
        headline: 'Sponsored invite confirmed',
        whatIsHappening: 'Your sponsored citizenship pass is verified at no cost to your wallet.',
        actionRequired: 'No action needed — activating your membership now.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Keep this page open for a few seconds while we mint your pass.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_direct':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Activating your Citizen membership',
        whatIsHappening: `Finalizing your Citizen NFT on ${destinationChainName} and setting up your dashboard access.`,
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment is confirmed on-chain and your membership will finish activating.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_cross_chain':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Activating your membership across chains',
        whatIsHappening: `Your payment on ${chainName} is confirmed. Relaying your Citizen pass to ${destinationChainName} — this usually takes 1 to 3 minutes.`,
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment is already confirmed on-chain. You can come back anytime to check your status.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_sponsored':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Activating your Citizen membership',
        whatIsHappening: `Minting your Citizen NFT on ${destinationChainName} using your verified payment or invite.`,
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment is recorded and will be reused automatically if you refresh.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'resuming_activation':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Resuming activation with your previous payment',
        whatIsHappening:
          'Reusing your confirmed on-chain payment to finish minting your Citizen pass. You are not being charged again.',
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment remains recorded on-chain while activation completes.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'checking_status':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Checking your on-chain membership status',
        whatIsHappening: `Checking ${destinationChainName} to see if your Citizen pass is already active.`,
        actionRequired: 'No action needed — this takes a few seconds.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Safe to leave — your payment is already on-chain.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'recovery_discount_activation':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: true,
        headline: 'Payment received — activation paused',
        whatIsHappening:
          'Your discounted payment was already confirmed on-chain, so we locked the payment button to make sure you are never charged twice. Activation just needs to finish.',
        actionRequired:
          'Click "Resume activation (no extra charge)" to complete your membership using your confirmed payment, or check if it is already live.',
        userMustAct: true,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your payment is recorded on-chain and saved in this session so you can resume without paying again.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
        errorMessage,
      }

    case 'recovery_unverified_tx':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: true,
        headline: 'Payment submitted — waiting on confirmation',
        whatIsHappening:
          'Your payment transaction was already confirmed on-chain, so we have locked the payment button so you will not be charged again while confirmation catches up.',
        actionRequired:
          'Click "Check membership status" to verify whether your Citizen pass is live on-chain.',
        userMustAct: true,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — leaving this page will not cancel your on-chain transaction. You can return anytime to check your status.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
        errorMessage,
      }

    case 'complete':
      return {
        step: 'complete',
        substate,
        isRecovery: false,
        headline: "You're a Citizen!",
        whatIsHappening: 'Your Citizen membership is active on-chain and your dashboard is ready.',
        actionRequired: 'Continue to your Citizen dashboard whenever you are ready.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Safe to leave — your membership is live.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }
  }
}

export type PostMintSideEffectTask = {
  name: string
  run: () => Promise<unknown>
}

export type PostMintSideEffectSummary = {
  succeeded: string[]
  failed: Array<{ name: string; error: unknown }>
}

/**
 * Runs non-critical post-mint side effects (email tagging, referral XP,
 * Discord announcement) independently so a failure in any of them can NEVER
 * throw, block the welcome screen, or re-enable the payment button.
 */
export async function runPostMintNonCriticalTasks(
  tasks: ReadonlyArray<PostMintSideEffectTask>
): Promise<PostMintSideEffectSummary> {
  const succeeded: string[] = []
  const failed: Array<{ name: string; error: unknown }> = []

  await Promise.all(
    tasks.map(async (task) => {
      try {
        const result = await task.run()
        // Treat non-2xx Fetch Response objects as logged failures rather than
        // silent successes, while still never throwing to the caller.
        if (
          result &&
          typeof result === 'object' &&
          'ok' in result &&
          (result as { ok?: unknown }).ok === false
        ) {
          const status = 'status' in result ? (result as { status?: unknown }).status : 'unknown'
          failed.push({
            name: task.name,
            error: new Error(`${task.name} responded with HTTP ${String(status)}`),
          })
          return
        }
        succeeded.push(task.name)
      } catch (error) {
        failed.push({ name: task.name, error })
      }
    })
  )

  return { succeeded, failed }
}

export function getUnresolvedCheckoutStorageKey(address: string): string {
  return `${UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY}_${address.toLowerCase()}`
}

function parseUnresolvedCheckoutPayment(
  raw: string | null,
  address?: string
): UnresolvedCheckoutPayment | null {
  if (!raw) return null
  const parsed = JSON.parse(raw)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed.kind !== 'discount_activation_failed' &&
      parsed.kind !== 'tx_submitted_unverified') ||
    typeof parsed.address !== 'string' ||
    typeof parsed.submittedAt !== 'number'
  ) {
    return null
  }
  if (address && parsed.address.toLowerCase() !== address.toLowerCase()) {
    return null
  }
  return {
    kind: parsed.kind,
    mode:
      parsed.mode === 'discount' ||
      parsed.mode === 'direct' ||
      parsed.mode === 'cross_chain' ||
      parsed.mode === 'free'
        ? parsed.mode
        : 'direct',
    address: parsed.address,
    txHash: typeof parsed.txHash === 'string' ? parsed.txHash : undefined,
    chainId: typeof parsed.chainId === 'number' ? parsed.chainId : undefined,
    chainName: typeof parsed.chainName === 'string' ? parsed.chainName : undefined,
    token: typeof parsed.token === 'string' ? parsed.token : undefined,
    dueWei: typeof parsed.dueWei === 'string' ? parsed.dueWei : undefined,
    imageUri: typeof parsed.imageUri === 'string' ? parsed.imageUri : undefined,
    errorMessage: typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined,
    submittedAt: parsed.submittedAt,
  }
}

export function readUnresolvedCheckoutPayment(
  address?: string
): UnresolvedCheckoutPayment | null {
  if (typeof window === 'undefined' || !address) return null
  try {
    const scopedRaw = sessionStorage.getItem(getUnresolvedCheckoutStorageKey(address))
    const scoped = parseUnresolvedCheckoutPayment(scopedRaw, address)
    if (scoped) return scoped

    // Backwards-compatible fallback if an entry was written under the legacy unscoped key.
    const legacyRaw = sessionStorage.getItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY)
    return parseUnresolvedCheckoutPayment(legacyRaw, address)
  } catch {
    return null
  }
}

export function writeUnresolvedCheckoutPayment(payment: UnresolvedCheckoutPayment) {
  if (typeof window === 'undefined' || !payment.address) return
  try {
    sessionStorage.setItem(
      getUnresolvedCheckoutStorageKey(payment.address),
      JSON.stringify(payment)
    )
  } catch {
    /* ignore */
  }
}

export function clearUnresolvedCheckoutPayment(address?: string) {
  if (typeof window === 'undefined') return
  try {
    if (address) {
      sessionStorage.removeItem(getUnresolvedCheckoutStorageKey(address))
      const legacy = parseUnresolvedCheckoutPayment(
        sessionStorage.getItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY),
        address
      )
      if (legacy) {
        sessionStorage.removeItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY)
      }
      return
    }
    sessionStorage.removeItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY)
  } catch {
    /* ignore */
  }
}
