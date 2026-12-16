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
  { id: 'creating_team', label: 'Creating Team' },
  { id: 'complete', label: 'Your Team is live' },
]

export const UNRESOLVED_TEAM_CHECKOUT_SESSION_KEY = 'CreateTeam_unresolvedCheckoutPayment'
export const COMPLETED_TEAM_MINT_SESSION_KEY = 'CreateTeam_completedMint'
const UNRESOLVED_TEAM_PAYMENT_TTL_MS = 24 * 60 * 60 * 1000

export type CompletedTeamMintRecord = {
  address: string
  tokenId: string
  txHash: string
  teamName: string
  imageUri?: string
  completedAt: number
}

export function shouldBlockTeamRepayment(params: {
  isLoadingMint: boolean
  mintComplete: boolean
  unresolvedPayment: UnresolvedTeamCheckoutPayment | null
}): boolean {
  return params.isLoadingMint || params.mintComplete || params.unresolvedPayment !== null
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
        headline: 'Checking payment details',
        whatIsHappening: `Verifying your ${chainName} balance and current Team passport quote before sending anything.`,
        actionRequired: 'No action needed — this usually takes a few seconds.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Stay on this page while we verify your payment readiness.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'preparing_team':
      return {
        step: 'checking_payment',
        substate,
        isRecovery: false,
        headline: 'Preparing your Team record',
        whatIsHappening:
          'Uploading your Team roles and passport metadata to IPFS before requesting payment so you are never charged if upload fails.',
        actionRequired: 'No action needed right now.',
        userMustAct: false,
        safeToLeave: false,
        safeToLeaveDetail: 'Keep this page open until your transaction is submitted.',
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
        whatIsHappening: `Submitting your Team creation transaction on ${chainName} (passport, roles, and Safe multisig treasury).`,
        actionRequired:
          'Approve the transaction if your wallet prompts you. Otherwise, no action needed.',
        userMustAct: true,
        safeToLeave: false,
        safeToLeaveDetail: 'Keep this page open until your transaction is confirmed on-chain.',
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
          'Your transaction has been confirmed on-chain. You will not be charged again while we finalize your Team.',
        actionRequired: 'No action needed — opening your Team welcome screen next.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your Team is already recorded on-chain, though staying opens your welcome screen automatically.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'creating_team':
      return {
        step: 'creating_team',
        substate,
        isRecovery: false,
        headline: 'Finalizing your Team passport',
        whatIsHappening: `Setting up your Team NFT, Safe multisig treasury, and role permissions on ${chainName}.`,
        actionRequired: 'No action needed.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail:
          'Safe to leave — your transaction is confirmed on-chain and your Team is live.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'checking_status':
      return {
        step: 'creating_team',
        substate,
        isRecovery: false,
        headline: 'Checking your on-chain Team status',
        whatIsHappening: `Checking ${chainName} for your submitted Team creation transaction receipt.`,
        actionRequired: 'No action needed — this takes a few seconds.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Safe to leave — your transaction is already on-chain.',
        blocksRepayment: true,
        txHash,
        explorerUrl,
      }

    case 'recovery_unverified_tx':
      return {
        step: 'creating_team',
        substate,
        isRecovery: true,
        headline: 'Transaction submitted — waiting on confirmation',
        whatIsHappening:
          'Your Team creation transaction was already submitted on-chain, so we locked the payment button to make sure you are never charged twice while confirmation finishes.',
        actionRequired:
          'Click "Check team status" to verify whether your Team passport has confirmed on-chain.',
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
        headline: 'Your Team is live!',
        whatIsHappening:
          'Your Team passport and Safe multisig treasury are active on-chain. You can customize your Team logo right now or head to your Team page.',
        actionRequired: 'Continue to your Team page whenever you are ready.',
        userMustAct: false,
        safeToLeave: true,
        safeToLeaveDetail: 'Safe to leave — your Team is live on-chain.',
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
  if (Date.now() - parsed.submittedAt > UNRESOLVED_TEAM_PAYMENT_TTL_MS) {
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
  return null
}

export function writeUnresolvedTeamCheckoutPayment(payment: UnresolvedTeamCheckoutPayment) {
  if (typeof window === 'undefined' || !payment.address) return
  const key = getUnresolvedTeamCheckoutStorageKey(payment.address)
  const serialized = JSON.stringify(payment)
  try {
    getPersistentStorage()?.setItem(key, serialized)
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.setItem(key, serialized)
  } catch {
    /* ignore */
  }
}

export function clearUnresolvedTeamCheckoutPayment(address?: string) {
  if (typeof window === 'undefined' || !address) return
  const key = getUnresolvedTeamCheckoutStorageKey(address)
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
      completedAt: parsed.completedAt,
    }
  } catch {
    return null
  }
}

export function writeCompletedTeamMint(record: CompletedTeamMintRecord) {
  if (typeof window === 'undefined' || !record.address) return
  try {
    sessionStorage.setItem(
      getCompletedTeamMintStorageKey(record.address),
      JSON.stringify(record)
    )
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
