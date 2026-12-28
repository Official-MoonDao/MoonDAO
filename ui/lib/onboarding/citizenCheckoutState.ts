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

export type UnresolvedCheckoutPaymentKind = 'discount_activation_failed' | 'tx_submitted_unverified'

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
  /** What the member's own payment sent, before gas and bridge fees. */
  memberWei?: string
  paymentMethod?: 'card' | 'crypto'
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
  | 'awaiting_payment'
  | 'payment_confirmed'
  | 'sponsored_verified'
  | 'activating_direct'
  | 'activating_cross_chain'
  | 'activating_sponsored'
  | 'approving_trial'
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
  /** Nobody paid, so the screen must not talk about a payment. */
  free?: boolean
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
  { id: 'activating_membership', label: 'Creating your citizenship' },
  { id: 'complete', label: "You're a Citizen" },
]

export const FREE_CHECKOUT_PROGRESS_STEPS: typeof CHECKOUT_PROGRESS_STEPS = [
  { id: 'checking_payment', label: 'Checking your invite' },
  { id: 'payment_received', label: 'Invite confirmed' },
  { id: 'activating_membership', label: 'Creating your citizenship' },
  { id: 'complete', label: "You're a Citizen" },
]

const FREE_CHECKOUT_COPY: Partial<
  Record<CheckoutProgressSubstate, Partial<Omit<CheckoutProgressView, 'step' | 'substate'>>>
> = {
  preparing_profile: {
    whatIsHappening: 'We are saving your name and photo.',
    safeToLeaveDetail: 'This takes a few more seconds.',
  },
  checking_status: { safeToLeaveDetail: 'Your citizenship will finish on its own.' },
  recovery_unverified_tx: {
    headline: 'Your citizenship is on its way',
    whatIsHappening:
      'It is taking longer than usual to show up. It is still free, and this page keeps checking.',
    safeToLeaveDetail: 'Your citizenship will finish on its own.',
  },
}

export const DISCOUNT_TRANSFER_GAS_UNITS = BigInt(50000)

export const UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY = 'CreateCitizen_unresolvedCheckoutPayment'

const EXPLORER_TX_BASE_BY_CHAIN_ID: Record<number, string> = {
  1: 'https://etherscan.io/tx/',
  8453: 'https://basescan.org/tx/',
  42161: 'https://arbiscan.io/tx/',
  11155111: 'https://sepolia.etherscan.io/tx/',
  421614: 'https://sepolia.arbiscan.io/tx/',
}

export function getExplorerTxUrl(
  chainId: number | undefined,
  txHash: string | undefined
): string | undefined {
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
    saved.token === params.token && saved.address.toLowerCase() === params.address.toLowerCase()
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
      effectiveGasPrice > BigInt(0) ? effectiveGasPrice * DISCOUNT_TRANSFER_GAS_UNITS : BigInt(0)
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
  free?: boolean
}

export function buildCheckoutProgressView({
  free,
  ...input
}: BuildCheckoutProgressViewInput): CheckoutProgressView {
  const view = buildPaidCheckoutProgressView(input)
  return free ? { ...view, ...FREE_CHECKOUT_COPY[view.substate], free } : view
}

function buildPaidCheckoutProgressView({
  substate,
  chainName = 'Arbitrum',
  destinationChainName = 'Arbitrum',
  txHash,
  chainId,
  errorMessage,
}: Omit<BuildCheckoutProgressViewInput, 'free'>): CheckoutProgressView {
  const explorerUrl = getExplorerTxUrl(chainId, txHash)

  switch (substate) {
    case 'checking_balance':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Checking your payment',
        whatIsHappening: 'This takes a few seconds.',
        actionRequired: 'Nothing to do yet.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Nothing has been charged yet.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'verifying_invite':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Checking your invite',
        whatIsHappening: 'This takes a few seconds.',
        actionRequired: 'Nothing to do yet.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'We are about to create your citizenship.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'preparing_profile':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Preparing your passport',
        whatIsHappening: 'We save your name and photo first, so you only pay once they are safe.',
        actionRequired: 'Nothing to do yet.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Nothing has been charged yet.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'confirming_payment':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Confirming your payment',
        whatIsHappening: 'This usually takes a few seconds.',
        actionRequired: 'If your wallet asks, approve the payment.',
        userMustAct: true,
        safeToLeave: false,
        safeToLeaveDetail: 'Your payment is still being confirmed.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'awaiting_payment':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Confirming your payment',
        whatIsHappening: 'You already paid. We are waiting for the network to confirm it.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Leaving does not cancel your payment.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'payment_confirmed':
      return {
        step: 'payment_received',
        substate,
        isRecovery: false,
        headline: 'Payment received',
        whatIsHappening: 'Your payment is confirmed. We are creating your citizenship now.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your citizenship will finish on its own.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'sponsored_verified':
      return {
        step: 'payment_received',
        substate,
        isRecovery: false,
        headline: 'Invite confirmed',
        whatIsHappening: 'Your citizenship is free. We are creating it now.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'This takes a few more seconds.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_direct':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Creating your citizenship',
        whatIsHappening: 'Your payment is confirmed. This is the last step.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your citizenship will finish on its own.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_cross_chain':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Creating your citizenship',
        whatIsHappening: `Your payment on ${chainName} is confirmed. It takes 1 to 3 minutes to reach ${destinationChainName}.`,
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Come back any time to see your citizenship.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'approving_trial':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Approve your free trial',
        whatIsHappening: 'This lets MoonDAO set the length of your trial. It is free.',
        actionRequired: 'If your wallet asks, approve the request.',
        userMustAct: true,
        safeToLeave: false,
        safeToLeaveDetail: 'We are waiting for your approval.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'activating_sponsored':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Creating your citizenship',
        whatIsHappening: 'This is the last step.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'If you leave, open this page again to finish.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'resuming_activation':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Finishing your citizenship',
        whatIsHappening:
          'We are using the payment you already made. You are not being charged again.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your payment stays recorded.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'checking_status':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: false,
        headline: 'Looking for your citizenship',
        whatIsHappening: `Checking ${destinationChainName}. This takes a few seconds.`,
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your payment stays recorded.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'recovery_discount_activation':
      return {
        step: 'activating_membership',
        substate,
        isRecovery: true,
        headline: 'We have your payment',
        whatIsHappening:
          'Your citizenship did not finish, so we need one more try. The pay button is off so you cannot be charged twice.',
        actionRequired: 'Choose "Resume activation" to finish with the payment you already made.',
        userMustAct: true,
        safeToLeave: true,
        safeToLeaveDetail: 'You can come back in this tab and finish later.',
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
        headline: 'Your payment is still processing',
        whatIsHappening:
          'We sent your payment but have not seen the result yet. The pay button is off so you cannot be charged twice.',
        actionRequired: 'Wait a moment, then choose "Check membership status".',
        userMustAct: true,
        safeToLeave: true,
        safeToLeaveDetail: 'Leaving does not cancel your payment.',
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
        headline: "You're a Citizen",
        whatIsHappening: 'Your citizenship is active.',
        actionRequired: 'Go to your dashboard.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your citizenship is active.',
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
    (parsed.kind !== 'discount_activation_failed' && parsed.kind !== 'tx_submitted_unverified') ||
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
    memberWei:
      typeof parsed.memberWei === 'string' && /^\d+$/.test(parsed.memberWei)
        ? parsed.memberWei
        : undefined,
    paymentMethod:
      parsed.paymentMethod === 'card' || parsed.paymentMethod === 'crypto'
        ? parsed.paymentMethod
        : undefined,
    imageUri: typeof parsed.imageUri === 'string' ? parsed.imageUri : undefined,
    errorMessage: typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined,
    submittedAt: parsed.submittedAt,
  }
}

/** A closed tab loses sessionStorage, and a payment can outlive its tab. */
function checkoutStorages(): Storage[] {
  const storages: Storage[] = []
  for (const name of ['sessionStorage', 'localStorage'] as const) {
    try {
      const storage = globalThis[name]
      if (storage) storages.push(storage)
    } catch {
      /* storage is turned off */
    }
  }
  return storages
}

export function readUnresolvedCheckoutPayment(address?: string): UnresolvedCheckoutPayment | null {
  if (typeof window === 'undefined' || !address) return null
  for (const storage of checkoutStorages()) {
    // The unscoped key is from an older version.
    for (const key of [
      getUnresolvedCheckoutStorageKey(address),
      UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY,
    ]) {
      try {
        const payment = parseUnresolvedCheckoutPayment(storage.getItem(key), address)
        if (payment) return payment
      } catch {
        /* not readable */
      }
    }
  }
  return null
}

export function writeUnresolvedCheckoutPayment(payment: UnresolvedCheckoutPayment) {
  if (typeof window === 'undefined' || !payment.address) return
  // Later updates about the same payment do not repeat what was sent.
  const saved = payment.txHash ? readUnresolvedCheckoutPayment(payment.address) : null
  if (saved?.txHash === payment.txHash) {
    payment = {
      ...payment,
      memberWei: payment.memberWei ?? saved?.memberWei,
      paymentMethod: payment.paymentMethod ?? saved?.paymentMethod,
    }
  }
  for (const storage of checkoutStorages()) {
    try {
      storage.setItem(getUnresolvedCheckoutStorageKey(payment.address), JSON.stringify(payment))
    } catch {
      /* full or turned off */
    }
  }
}

const REPORTED_MINT_KEY_PREFIX = 'citizen_mint_reported:'

/**
 * True the first time it is asked about a payment in this browser. Two tabs can
 * both see the same citizenship land, and only one may count it.
 */
export function claimMintReport(txHash: string | undefined): boolean {
  if (typeof window === 'undefined' || !txHash) return true
  try {
    const key = `${REPORTED_MINT_KEY_PREFIX}${txHash.toLowerCase()}`
    if (window.localStorage.getItem(key)) return false
    window.localStorage.setItem(key, '1')
  } catch {
    /* Storage is off, so there is no other tab to compare with. */
  }
  return true
}

/**
 * What analytics may say about a citizenship found after its payment looked
 * lost. Only a payment the network confirms is evidence of a purchase. A
 * discount stays unverified, because only the server knows if it was accepted.
 */
export function recoveredMintEvidence(payment: UnresolvedCheckoutPayment, receiptStatus: unknown) {
  const { mode, txHash, memberWei, paymentMethod } = payment
  const paid =
    Boolean(txHash) &&
    (mode === 'direct' || mode === 'cross_chain') &&
    (receiptStatus === '0x1' || receiptStatus === 'success')
  return {
    receipt: paid ? { status: 'success', transactionHash: txHash } : null,
    memberWei: paid && memberWei ? BigInt(memberWei) : undefined,
    payment_method: paymentMethod ?? ('crypto' as const),
    mint_type:
      mode === 'free'
        ? ('sponsored' as const)
        : mode === 'discount'
        ? ('discount' as const)
        : ('paid' as const),
  }
}

export function clearUnresolvedCheckoutPayment(address?: string) {
  if (typeof window === 'undefined') return
  for (const storage of checkoutStorages()) {
    try {
      if (address) storage.removeItem(getUnresolvedCheckoutStorageKey(address))
      const legacy = storage.getItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY)
      if (!address || parseUnresolvedCheckoutPayment(legacy, address)) {
        storage.removeItem(UNRESOLVED_CHECKOUT_PAYMENT_SESSION_KEY)
      }
    } catch {
      /* not readable */
    }
  }
}

// Long enough for a node to have heard of any payment that was really sent.
const LOST_PAYMENT_MS = 10 * 60 * 1000

/** What to do about a payment that was sent before this page loaded. */
export function pendingPaymentOutcome(input: {
  /** `0x1` or `0x0` from the receipt. Null while there is none. */
  receiptStatus: string | null
  /** Whether the network has the payment at all, confirmed or waiting. */
  known: boolean
  ageMs: number
}): 'waiting' | 'landed' | 'failed' | 'lost' {
  if (input.receiptStatus) return Number(input.receiptStatus) === 1 ? 'landed' : 'failed'
  return !input.known && input.ageMs > LOST_PAYMENT_MS ? 'lost' : 'waiting'
}

/** The screen for a payment found in storage when the page loads. */
export function restoredCheckoutSubstate(
  payment: UnresolvedCheckoutPayment
): CheckoutProgressSubstate {
  if (payment.kind === 'discount_activation_failed') return 'recovery_discount_activation'
  // An error message means someone was already told it is taking long.
  if (payment.mode === 'free' && !payment.errorMessage) return 'activating_sponsored'
  return payment.txHash && !payment.errorMessage ? 'awaiting_payment' : 'recovery_unverified_tx'
}
