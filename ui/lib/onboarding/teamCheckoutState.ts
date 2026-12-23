import { classifyMintError } from '@/lib/analytics/ga4'
import { getExplorerTxUrl } from '@/lib/onboarding/citizenCheckoutState'

export type TeamCheckoutStepId =
  | 'checking_payment'
  | 'payment_received'
  | 'creating_team'
  | 'complete'

export type TeamCheckoutSubstate =
  | 'checking_balance'
  | 'preparing_team'
  | 'confirming_payment'
  | 'payment_confirmed'
  | 'creating_team'
  | 'checking_status'
  | 'recovery_unverified_tx'
  | 'complete'

export type UnresolvedTeamCheckoutPayment = {
  kind: 'tx_submitted_unverified'
  address: string
  txHash: string
  chainId?: number
  chainName?: string
  teamName?: string
  imageUri?: string
  /** True when `imageUri` is the visitor's own logo rather than the default flag. */
  hasLogo?: boolean
  description?: string
  errorMessage?: string
  submittedAt: number
}

export type TeamCheckoutProgressView = {
  step: TeamCheckoutStepId
  substate: TeamCheckoutSubstate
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

export const TEAM_CHECKOUT_PROGRESS_STEPS: ReadonlyArray<{
  id: TeamCheckoutStepId
  label: string
}> = [
  { id: 'checking_payment', label: 'Checking payment' },
  { id: 'payment_received', label: 'Payment received' },
  { id: 'creating_team', label: 'Creating your team' },
  { id: 'complete', label: 'Your team is live' },
]

export const UNRESOLVED_TEAM_CHECKOUT_SESSION_KEY = 'CreateTeam_unresolvedCheckoutPayment'
export const COMPLETED_TEAM_MINT_SESSION_KEY = 'CreateTeam_completedMint'

export type CompletedTeamMintRecord = {
  address: string
  tokenId: string
  txHash: string
  teamName: string
  imageUri?: string
  /** True when `imageUri` is the visitor's own logo rather than the default flag. */
  hasLogo?: boolean
  completedAt: number
}

export function shouldBlockTeamRepayment(params: {
  isLoadingMint: boolean
  mintComplete: boolean
  unresolvedPayment: UnresolvedTeamCheckoutPayment | null
}): boolean {
  return params.isLoadingMint || params.mintComplete || params.unresolvedPayment !== null
}

/** Sent, but not seen on the network yet. It may still go through. */
export class UnconfirmedTeamPaymentError extends Error {
  constructor(readonly cause?: unknown) {
    super('The network has not confirmed your payment yet.')
    this.name = 'UnconfirmedTeamPaymentError'
  }
}

export class RevertedTeamPaymentError extends Error {
  constructor() {
    super('Your payment did not go through, so it was not taken. You can try again.')
    this.name = 'RevertedTeamPaymentError'
  }
}

/** Resolves only with the receipt of a payment that went through. */
export async function confirmTeamPayment<T extends { status?: string }>(
  wait: () => Promise<T | null | undefined>
): Promise<T> {
  let receipt: T | null | undefined
  try {
    receipt = await wait()
  } catch (err) {
    throw new UnconfirmedTeamPaymentError(err)
  }
  if (!receipt) throw new UnconfirmedTeamPaymentError()
  if (receipt.status === 'reverted') throw new RevertedTeamPaymentError()
  return receipt
}

/**
 * A payment this render may not know about yet: `recorded` when storage holds it,
 * `elsewhere` when the wallet created a team in another tab since `openedAt`.
 */
export function findEarlierTeamPayment(
  address: string,
  openedAt: number
): 'recorded' | 'elsewhere' | null {
  if (readUnresolvedTeamCheckoutPayment(address) || readCompletedTeamMint(address)) {
    return 'recorded'
  }
  return readLastTeamCreatedAt(address) > openedAt ? 'elsewhere' : null
}

/**
 * Sends the payment and waits for it. The record is stored as soon as there is a
 * hash and removed only when the network says the payment failed, so anything
 * else that goes wrong afterwards leaves repayment locked.
 */
export async function payAndRecordTeamPayment<T extends { status?: string }>({
  send,
  record,
  onRecorded,
  wait,
}: {
  send: () => Promise<string>
  record: (txHash: string) => UnresolvedTeamCheckoutPayment
  onRecorded: (payment: UnresolvedTeamCheckoutPayment) => void
  wait: (txHash: string) => Promise<T | null | undefined>
}): Promise<{ receipt: T; payment: UnresolvedTeamCheckoutPayment }> {
  const payment = record(await send())
  writeUnresolvedTeamCheckoutPayment(payment)
  onRecorded(payment)
  try {
    const receipt = await confirmTeamPayment(() => wait(payment.txHash))
    return { receipt, payment }
  } catch (err) {
    if (err instanceof RevertedTeamPaymentError) {
      clearUnresolvedTeamCheckoutPayment(payment.address)
    }
    throw err
  }
}

const paymentsInProgress = new Set<string>()

/**
 * Runs `pay` unless this wallet already has a payment being made, on this page,
 * on an earlier visit to it that is still waiting for the wallet, or in another
 * tab. Resolves false without running it in that case.
 */
export async function withTeamPaymentLock(
  address: string,
  pay: () => Promise<void>
): Promise<boolean> {
  const name = `CreateTeam_payment_${address.toLowerCase()}`
  if (paymentsInProgress.has(name)) return false
  paymentsInProgress.add(name)
  try {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
    if (!locks) {
      await pay()
      return true
    }
    return await locks.request(name, { ifAvailable: true }, async (lock) => {
      if (!lock) return false
      await pay()
      return true
    })
  } finally {
    paymentsInProgress.delete(name)
  }
}

/** Wallets and networks answer in stack traces. Those are for the console, not the buyer. */
function looksTechnical(message: string): boolean {
  return (
    message.length > 160 ||
    /0x[0-9a-f]{8,}|revert|rpc|json|undefined|cannot read|is not a function|<html|HTTP \d/i.test(
      message
    )
  )
}

/**
 * What to say under the pay button when a payment fails before it has a
 * transaction hash. Once the wallet has been asked to send, a dropped connection
 * can hide a payment that did go out, so only then point at the wallet's history.
 */
export function teamPaymentErrorMessage(err: unknown, sendRequested: boolean): string {
  const type = classifyMintError(err)
  if (type === 'rejected') return 'You cancelled the payment, so nothing was charged.'
  if (type === 'insufficient_funds') {
    return 'There is not quite enough in your wallet. Try again to add funds.'
  }
  if (sendRequested) {
    return 'We could not confirm that your payment was sent. Check your wallet for a recent payment before you try again.'
  }
  const message = err instanceof Error ? err.message.trim() : ''
  if (err instanceof TypeError || (type === 'network' && looksTechnical(message))) {
    return 'We lost the connection. Nothing was charged. Check your internet and try again.'
  }
  if (!message || looksTechnical(message)) {
    return 'Something went wrong. Nothing was charged. Try again in a moment.'
  }
  return message
}

export function getTeamCheckoutStepIndex(step: TeamCheckoutStepId): number {
  const idx = TEAM_CHECKOUT_PROGRESS_STEPS.findIndex((item) => item.id === step)
  return idx === -1 ? 0 : idx
}

export type BuildTeamCheckoutProgressViewInput = {
  substate: TeamCheckoutSubstate
  chainName?: string
  txHash?: string
  chainId?: number
  errorMessage?: string
}

export function buildTeamCheckoutProgressView({
  substate,
  chainName = 'Arbitrum',
  txHash,
  chainId,
  errorMessage,
}: BuildTeamCheckoutProgressViewInput): TeamCheckoutProgressView {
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

    case 'preparing_team':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Preparing your team',
        whatIsHappening: 'We save your name and logo first, so you only pay once they are safe.',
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
        whatIsHappening: `Sending your payment on ${chainName}. This usually takes a few seconds.`,
        actionRequired: 'If your wallet asks, approve the payment.',
        userMustAct: true,
        safeToLeave: false,
        safeToLeaveDetail: 'Your payment is still being confirmed.',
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
        whatIsHappening: 'Your payment is confirmed. We are opening your team now.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your team is already created.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'creating_team':
      return {
        step: 'creating_team',
        substate,
        isRecovery: false,
        headline: 'Creating your team',
        whatIsHappening: 'Your payment is confirmed. This is the last step.',
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your team will finish on its own.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'checking_status':
      return {
        step: 'creating_team',
        substate,
        isRecovery: false,
        headline: 'Looking for your team',
        whatIsHappening: `Checking ${chainName}. This takes a few seconds.`,
        actionRequired: 'Nothing to do.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your payment stays recorded.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'recovery_unverified_tx':
      return {
        step: 'creating_team',
        substate,
        isRecovery: true,
        headline: 'Your payment is still processing',
        whatIsHappening:
          'We sent your payment but have not seen the result yet. The pay button is off so you cannot be charged twice.',
        actionRequired: 'Wait a moment, then choose "Check team status".',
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
        headline: 'Your team is live',
        whatIsHappening: 'Your team and its treasury are ready.',
        actionRequired: 'Go to your team page.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Your team is live.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }
  }
}

export function getUnresolvedTeamCheckoutStorageKey(address: string): string {
  return `${UNRESOLVED_TEAM_CHECKOUT_SESSION_KEY}_${address.toLowerCase()}`
}

export function getCompletedTeamMintStorageKey(address: string): string {
  return `${COMPLETED_TEAM_MINT_SESSION_KEY}_${address.toLowerCase()}`
}

// A record that neither storage would take still has to block a second payment.
const unstoredPayments = new Map<string, UnresolvedTeamCheckoutPayment>()

function getPersistentStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage
  } catch {
    /* ignore */
  }
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) return sessionStorage
  } catch {
    /* ignore */
  }
  return null
}

function parseUnresolvedTeamCheckoutPayment(
  raw: string | null,
  address?: string
): UnresolvedTeamCheckoutPayment | null {
  if (!raw) return null
  const parsed = JSON.parse(raw)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.kind !== 'tx_submitted_unverified' ||
    typeof parsed.address !== 'string' ||
    typeof parsed.txHash !== 'string' ||
    !parsed.txHash ||
    typeof parsed.submittedAt !== 'number'
  ) {
    return null
  }
  if (address && parsed.address.toLowerCase() !== address.toLowerCase()) {
    return null
  }
  return {
    kind: 'tx_submitted_unverified',
    address: parsed.address,
    txHash: parsed.txHash,
    chainId: typeof parsed.chainId === 'number' ? parsed.chainId : undefined,
    chainName: typeof parsed.chainName === 'string' ? parsed.chainName : undefined,
    teamName: typeof parsed.teamName === 'string' ? parsed.teamName : undefined,
    imageUri: typeof parsed.imageUri === 'string' ? parsed.imageUri : undefined,
    hasLogo: typeof parsed.hasLogo === 'boolean' ? parsed.hasLogo : undefined,
    description: typeof parsed.description === 'string' ? parsed.description : undefined,
    errorMessage: typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined,
    submittedAt: parsed.submittedAt,
  }
}

export function readUnresolvedTeamCheckoutPayment(
  address?: string
): UnresolvedTeamCheckoutPayment | null {
  if (typeof window === 'undefined' || !address) return null
  const key = getUnresolvedTeamCheckoutStorageKey(address)
  try {
    const persistent = getPersistentStorage()
    const raw = persistent?.getItem(key) ?? null
    const parsed = parseUnresolvedTeamCheckoutPayment(raw, address)
    if (parsed) return parsed
    if (raw) persistent?.removeItem(key)
  } catch {
    /* ignore */
  }
  try {
    const raw = sessionStorage.getItem(key)
    const parsed = parseUnresolvedTeamCheckoutPayment(raw, address)
    if (parsed) return parsed
    if (raw) sessionStorage.removeItem(key)
  } catch {
    /* ignore */
  }
  return unstoredPayments.get(key) ?? null
}

export function writeUnresolvedTeamCheckoutPayment(payment: UnresolvedTeamCheckoutPayment) {
  if (typeof window === 'undefined' || !payment.address) return
  const key = getUnresolvedTeamCheckoutStorageKey(payment.address)
  const serialized = JSON.stringify(payment)
  let stored = false
  try {
    const persistent = getPersistentStorage()
    persistent?.setItem(key, serialized)
    stored = Boolean(persistent)
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.setItem(key, serialized)
    stored = true
  } catch {
    /* ignore */
  }
  if (stored) unstoredPayments.delete(key)
  else unstoredPayments.set(key, payment)
}

export function clearUnresolvedTeamCheckoutPayment(address?: string) {
  if (typeof window === 'undefined' || !address) return
  const key = getUnresolvedTeamCheckoutStorageKey(address)
  unstoredPayments.delete(key)
  try {
    getPersistentStorage()?.removeItem(key)
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export function readCompletedTeamMint(address?: string): CompletedTeamMintRecord | null {
  if (typeof window === 'undefined' || !address) return null
  try {
    const raw = sessionStorage.getItem(getCompletedTeamMintStorageKey(address))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.address !== 'string' ||
      typeof parsed.tokenId !== 'string' ||
      !parsed.tokenId ||
      typeof parsed.txHash !== 'string' ||
      typeof parsed.teamName !== 'string' ||
      typeof parsed.completedAt !== 'number'
    ) {
      return null
    }
    if (parsed.address.toLowerCase() !== address.toLowerCase()) return null
    return {
      address: parsed.address,
      tokenId: parsed.tokenId,
      txHash: parsed.txHash,
      teamName: parsed.teamName,
      imageUri: typeof parsed.imageUri === 'string' ? parsed.imageUri : undefined,
      hasLogo: typeof parsed.hasLogo === 'boolean' ? parsed.hasLogo : undefined,
      completedAt: parsed.completedAt,
    }
  } catch {
    return null
  }
}

const lastTeamCreatedKey = (address: string) => `CreateTeam_lastCreatedAt_${address.toLowerCase()}`

/** When this wallet last created a team in this browser, in any tab. */
export function readLastTeamCreatedAt(address?: string): number {
  if (typeof window === 'undefined' || !address) return 0
  try {
    return Number(localStorage.getItem(lastTeamCreatedKey(address))) || 0
  } catch {
    return 0
  }
}

export function writeCompletedTeamMint(record: CompletedTeamMintRecord) {
  if (typeof window === 'undefined' || !record.address) return
  try {
    localStorage.setItem(lastTeamCreatedKey(record.address), String(record.completedAt))
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.setItem(getCompletedTeamMintStorageKey(record.address), JSON.stringify(record))
  } catch {
    /* ignore */
  }
}

export function clearCompletedTeamMint(address?: string) {
  if (typeof window === 'undefined' || !address) return
  try {
    sessionStorage.removeItem(getCompletedTeamMintStorageKey(address))
  } catch {
    /* ignore */
  }
}
