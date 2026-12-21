import { REFERRAL_ADDRESS, REFERRAL_PATH } from '../citizen/referral'
import { COOKIE_CONSENT_EXEMPT_REGIONS } from '../geo/countryCode'
import { ATTRIBUTION_PARAM_KEYS } from './attribution'
import {
  pixelAddPaymentInfo,
  pixelCompleteRegistration,
  pixelInitiateCheckout,
  pixelPurchase,
} from './metaPixel'

/**
 * GA4 helpers for moondao.com (stream G-QPFCD9VH46).
 *
 * Page views are left to the gtag config hit plus Enhanced Measurement history
 * events. This module does not send a second page_view on route change.
 * `buildPagePath` is the correct pathname + search join (search keeps "?").
 *
 * Every call no-ops when `window` is missing (SSR). If `gtag` is not defined
 * yet, events are queued and sent by `flushPendingGa4` once the snippet loads.
 *
 * Ticket D (UTM and click ids) plugs in through `setAttributionGetter`.
 * `getAttribution()` is merged into mint success, purchase, and mint_error.
 */

export const GA_MEASUREMENT_ID = 'G-QPFCD9VH46'

export const INTERNAL_QUERY_PARAM = 'internal'
export const INTERNAL_COOKIE_NAME = 'internal'

const BLOCKED_KEYS = new Set([
  'address',
  'email',
  'name',
  'wallet',
  'wallet_address',
  'user_address',
  'user_email',
  'full_name',
  'first_name',
  'last_name',
  'username',
  'referredby',
  'referred_by',
  'referrer',
  'first_referrer',
  'referreraddress',
])

const WALLET_ADDRESS = /0x[0-9a-f]{40}(?![0-9a-f])/i
const TX_HASH = /^0x[0-9a-fA-F]{64}$/
// Exclude raw referrers. Campaign attribution may not add payment fields to
// an event that deliberately omits them.
const GA_ATTRIBUTION_KEYS = new Set(
  [...ATTRIBUTION_PARAM_KEYS, 'landing_page'].flatMap((key) => [key, `first_${key}`])
)

export type AnalyticsPlan = 'citizen' | 'team'
export type PaymentMethod = 'crypto' | 'card'
/**
 * How the citizen mint is priced.
 * `paid` is the public year price. `sponsored` is a free invite (the relayer
 * pays). `discount` is an invite that still charges a quoted share.
 */
export type MintType = 'paid' | 'sponsored' | 'discount'
export type OnrampProviderName = 'card' | 'coinbase' | 'moonpay'
export type PhotoAiStatus = 'success' | 'fail' | 'timeout'
export type AttributionParams = Record<string, string | number>

type GtagFn = (...args: any[]) => void

declare global {
  interface Window {
    gtag?: GtagFn
    dataLayer?: any[]
  }
}

const pending: unknown[][] = []
const MAX_PENDING = 30
const citizenshipLandingViews = new Set<string>()

let attributionGetter: () => AttributionParams | null | undefined = () => ({})
let moonbaseEngagedSent = false
let moonbaseEngagedHeld = false
let moonbaseEngagedLocation: string | undefined
let consentHoldTimer: unknown = null
// 'unknown' is the gap before CookieBanner's country lookup returns. A canvas
// tap can qualify in that gap. 'prompt' means the banner is waiting on a
// choice. Granted, denied, and passthrough (lookup failed) release the hit.
let consentGate: 'unknown' | 'prompt' | 'granted' | 'denied' | 'passthrough' = 'unknown'

// Long enough for the country lookup on a slow phone, short enough that a
// missing banner still records exempt-region visitors.
const CONSENT_HOLD_MS = 8_000

export const ENTRY_PATH_STORAGE_KEY = 'md_entry_path'
export const MOONBASE_ENGAGED_STORAGE_KEY = 'md_moonbase_engaged'
const ENTRY_PATH_MAX = 100

function clearConsentHoldTimer() {
  if (consentHoldTimer == null) return
  const timer = consentHoldTimer
  consentHoldTimer = null
  try {
    if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
      window.clearTimeout(timer as ReturnType<typeof window.setTimeout>)
    }
  } catch {
    // The timer already ran, or this environment has no timer.
  }
}

export function resetAnalyticsState() {
  pending.length = 0
  citizenshipLandingViews.clear()
  attributionGetter = () => ({})
  moonbaseEngagedSent = false
  moonbaseEngagedHeld = false
  moonbaseEngagedLocation = undefined
  consentGate = 'unknown'
  clearConsentHoldTimer()
}

/** Other branches register UTM / click-id params here. Must not throw into callers. */
export function setAttributionGetter(getter: () => AttributionParams | null | undefined) {
  attributionGetter = getter
}

export function getAttribution(): AttributionParams {
  try {
    return cleanAttribution(attributionGetter())
  } catch {
    return {}
  }
}

export function safeMeasurementId(id: string | undefined | null): string {
  if (id && /^G-[A-Z0-9]+$/.test(id)) return id
  return GA_MEASUREMENT_ID
}

/**
 * Join a pathname and a search string without dropping "?".
 * `search` may be "", "tab=about", or "?tab=about".
 */
export function buildPagePath(pathname: string, search?: string | null): string {
  const path = pathname && pathname.startsWith('/') ? pathname : `/${pathname || ''}`
  if (search == null) return path
  const query = search.startsWith('?') ? search.slice(1) : search
  if (!query) return path
  return `${path}?${query}`
}

export function gtagReady(): boolean {
  return typeof window !== 'undefined' && typeof window.gtag === 'function'
}

function isMoonbaseEngagedCall(args: unknown[]): boolean {
  return args[0] === 'event' && args[1] === 'moonbase_engaged'
}

function enqueueGa4(args: unknown[]) {
  pending.push(args)
  // The session flag is written when the event is handed off, so an evicted
  // moonbase_engaged is never retried. Drop older calls first.
  while (pending.length > MAX_PENDING) {
    const drop = pending.findIndex((item) => !isMoonbaseEngagedCall(item))
    if (drop === -1) {
      pending.shift()
      return
    }
    pending.splice(drop, 1)
  }
}

function callGtag(...args: unknown[]) {
  if (typeof window === 'undefined') return
  if (typeof window.gtag !== 'function') {
    enqueueGa4(args)
    return
  }
  window.gtag(...args)
}

export function flushPendingGa4() {
  if (!gtagReady()) return
  const queued = pending.splice(0, pending.length)
  for (const args of queued) {
    window.gtag!(...args)
  }
}

function cleanAttribution(input: unknown): AttributionParams {
  if (!input || typeof input !== 'object') return {}
  const out: AttributionParams = {}
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!GA_ATTRIBUTION_KEYS.has(key)) continue
    if (typeof value === 'string') {
      if (value.includes('@')) continue
      if (WALLET_ADDRESS.test(value)) continue
      out[key] = value
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value
    }
  }
  return out
}

function sanitize(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(params)) {
    if (BLOCKED_KEYS.has(key.toLowerCase())) continue
    if (value === undefined || value === null) continue
    if (typeof value === 'string' && WALLET_ADDRESS.test(value)) continue
    out[key] = value
  }
  return out
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function transactionIdFromReceipt(receipt: unknown): string | undefined {
  if (!receipt || typeof receipt !== 'object') return undefined
  const record = receipt as { transactionHash?: unknown; hash?: unknown }
  const hash = record.transactionHash || record.hash
  return typeof hash === 'string' && TX_HASH.test(hash) ? hash : undefined
}

function sendEvent(name: string, params: Record<string, unknown>, includeAttribution: boolean) {
  const body = includeAttribution ? { ...getAttribution(), ...sanitize(params) } : sanitize(params)
  callGtag('event', name, body)
}

/** A sponsor lead acting on /partnerships or the printable prize brief. */
export function trackSponsorCtaClick(params: {
  action: 'book_call' | 'email' | 'open_brief' | 'print_brief'
  cta_location: string
}) {
  if (!params.cta_location) return
  sendEvent('sponsor_cta_click', { action: params.action, cta_location: params.cta_location }, true)
}

export function trackJoinCtaClick(params: {
  cta_location: string
  plan: AnalyticsPlan
  angle?: string
}) {
  if (!params.cta_location) return
  const utmSource = getAttribution().utm_source
  const angle = safeAngle(params.angle)
  sendEvent(
    'join_cta_click',
    {
      cta_location: params.cta_location,
      plan: params.plan,
      ...(angle ? { angle } : {}),
      ...(typeof utmSource === 'string' && utmSource ? { utm_source: utmSource } : {}),
      ...gaDebugParam(),
    },
    false
  )
}

/**
 * `payment_method` is `card` when the visitor opened the fiat onramp or came
 * back from it, and `crypto` otherwise (a wallet that already covered the
 * mint). The value is whatever is true at the moment this fires. A later
 * onramp does not rewrite an event that already went out as crypto.
 *
 * For Citizenship this fires once, when the checkout step is shown and the
 * price is known. Team still fires it when the sign-up page has a price.
 * Meta InitiateCheckout goes out with the citizen call.
 */
export function trackBeginCheckout(params: {
  plan: AnalyticsPlan
  payment_method: PaymentMethod
  value_eth: number
  value: number
}) {
  const valueEth = finiteNumber(params.value_eth)
  const value = finiteNumber(params.value)
  if (valueEth === undefined || value === undefined) return
  if (params.plan === 'citizen') pixelInitiateCheckout(value)
  sendEvent(
    'begin_checkout',
    {
      plan: params.plan,
      payment_method: params.payment_method,
      value_eth: valueEth,
      currency: 'USD',
      value,
      ...gaDebugParam(),
    },
    false
  )
}

export const CITIZEN_SIGNUP_STEPS = [
  'design_step',
  'profile_step',
  'signin_prompt',
  'review_step',
  'terms_accepted',
  'mint_clicked',
  'needs_funds',
  'mint_submitted',
] as const
export type CitizenSignupStep = (typeof CITIZEN_SIGNUP_STEPS)[number]

// One event name per step, so the funnel reads in GA4 without registering a
// custom dimension for a `step` parameter. `onramp_returned` is intentionally
// not in this list: that return must send even when other step names on this
// mount were already recorded.
export function trackCitizenSignupStep(
  step: CitizenSignupStep,
  params?: Record<string, string | number | boolean>
) {
  if (!CITIZEN_SIGNUP_STEPS.includes(step)) return
  sendEvent(
    `citizen_signup_${step}`,
    { plan: 'citizen', ...(params || {}), ...gaDebugParam() },
    false
  )
}

function safeAngle(angle: string | null | undefined): string | undefined {
  if (!angle) return undefined
  const safe = String(angle).trim().slice(0, 40)
  if (!safe || safe.includes('@')) return undefined
  return safe
}

/** Crop accepted and the design step advances. Not deduped here. */
export function trackCitizenPhotoUploaded(params: {
  photo_ready: 'crop'
  had_existing_profile: boolean
}) {
  if (params.photo_ready !== 'crop') return
  sendEvent(
    'citizen_signup_photo_uploaded',
    {
      plan: 'citizen',
      photo_ready: 'crop',
      had_existing_profile: params.had_existing_profile === true,
      ...gaDebugParam(),
    },
    false
  )
}

const IN_APP_APPS = ['instagram', 'facebook', 'threads', 'tiktok', 'linkedin', 'snapchat'] as const
const IN_APP_OSES = ['ios', 'android', 'other'] as const
const IN_APP_ACTIONS = ['open_link', 'copy_link', 'continue_here'] as const

function inAppParamsValid(app: string, os: string): boolean {
  return (
    (IN_APP_APPS as readonly string[]).includes(app) &&
    (IN_APP_OSES as readonly string[]).includes(os)
  )
}

/** The citizen flow opened inside a social app's embedded browser. */
export function trackCitizenInAppBrowser(params: { app: string; os: string }) {
  if (!inAppParamsValid(params.app, params.os)) return
  sendEvent(
    'citizen_signup_in_app_browser',
    { plan: 'citizen', app: params.app, os: params.os, ...gaDebugParam() },
    false
  )
}

/** What the visitor did with the in-app browser notice. Not deduped. */
export function trackCitizenInAppAction(params: { action: string; app: string; os: string }) {
  if (!(IN_APP_ACTIONS as readonly string[]).includes(params.action)) return
  if (!inAppParamsValid(params.app, params.os)) return
  sendEvent(
    'citizen_signup_in_app_action',
    { plan: 'citizen', action: params.action, app: params.app, os: params.os, ...gaDebugParam() },
    false
  )
}

/** A new citizen portrait job was submitted. Resuming a job does not call this. */
export function trackCitizenPhotoAiStarted() {
  sendEvent('citizen_signup_photo_ai_started', { plan: 'citizen', ...gaDebugParam() }, false)
}

/**
 * True only when the provider error text says the face check failed.
 * Undefined when the failure is generic, so callers omit the parameter.
 */
export function faceCheckFailedFromText(text: string | null | undefined): boolean | undefined {
  if (!text) return undefined
  const lower = text.toLowerCase()
  if (
    /\b(no face|face not found|face detection|insightface|failed to detect a face|no face detected|face check)\b/.test(
      lower
    )
  ) {
    return true
  }
  return undefined
}

export function faceCheckFailedFromJob(job: unknown, err?: unknown): boolean | undefined {
  const parts: string[] = []
  if (job && typeof job === 'object') {
    const record = job as Record<string, unknown>
    for (const key of ['error', 'message', 'detail', 'details', 'reason', 'status']) {
      const value = record[key]
      if (typeof value === 'string') parts.push(value)
    }
  }
  if (typeof err === 'string') parts.push(err)
  else if (
    err &&
    typeof err === 'object' &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    parts.push((err as { message: string }).message)
  }
  return faceCheckFailedFromText(parts.join(' '))
}

export function trackCitizenPhotoAiResult(params: {
  status: PhotoAiStatus
  used_original: boolean
  photo_method: 'ai' | 'original'
  face_check_failed?: boolean
}) {
  if (params.status !== 'success' && params.status !== 'fail' && params.status !== 'timeout') return
  if (params.photo_method !== 'ai' && params.photo_method !== 'original') return
  sendEvent(
    'citizen_signup_photo_ai_result',
    {
      plan: 'citizen',
      status: params.status,
      used_original: params.used_original === true,
      photo_method: params.photo_method,
      ...(params.face_check_failed === undefined
        ? {}
        : { face_check_failed: params.face_check_failed === true }),
      ...gaDebugParam(),
    },
    false
  )
}

/** Profile answers were read back and the wizard can advance. */
export function trackCitizenProfileSubmitted(params: { signed_in: boolean }) {
  sendEvent(
    'citizen_signup_profile_submitted',
    { plan: 'citizen', signed_in: params.signed_in === true, ...gaDebugParam() },
    false
  )
  pixelCompleteRegistration()
}

export function classifyProfileError(error: unknown): string {
  const err = (error || {}) as { message?: string; status?: number }
  const raw = `${err.status ?? ''} ${err.message || ''}`.toLowerCase()
  if (
    raw.includes('session') ||
    raw.includes('unauthorized') ||
    raw.includes(' 401') ||
    raw.includes('status: 401')
  ) {
    return 'auth'
  }
  if (raw.includes('timed out') || raw.includes('timeout')) return 'timeout'
  if (
    raw.includes('failed to fetch') ||
    raw.includes('network') ||
    /last status:\s*0\b/.test(raw)
  ) {
    return 'network'
  }
  if (/last status:\s*404\b/.test(raw) || raw.includes('not ready')) return 'not_ready'
  return 'unknown'
}

export function trackCitizenProfileError(params: { error_type: string }) {
  if (!params.error_type) return
  sendEvent(
    'citizen_signup_profile_error',
    { plan: 'citizen', error_type: params.error_type, ...gaDebugParam() },
    false
  )
}

/**
 * Fiat onramp modal opened from the citizen checkout. Meta AddPaymentInfo uses
 * the checkout value in USD when it is known and positive. `chain` is the
 * wallet chain slug (arbitrum, base, ethereum), not a display name.
 * `shortfall_eth` is the deficit before the onramp's fee buffer.
 */
export function trackCitizenOnrampOpened(params: {
  onramp_provider: OnrampProviderName
  shortfall_eth: number
  chain: string
  value_usd?: number
}) {
  const shortfall = finiteNumber(params.shortfall_eth)
  if (shortfall === undefined || shortfall < 0) return
  if (!params.chain) return
  if (
    params.onramp_provider !== 'card' &&
    params.onramp_provider !== 'coinbase' &&
    params.onramp_provider !== 'moonpay'
  ) {
    return
  }
  sendEvent(
    'citizen_signup_onramp_opened',
    {
      plan: 'citizen',
      onramp_provider: params.onramp_provider,
      shortfall_eth: shortfall,
      chain: params.chain,
      ...gaDebugParam(),
    },
    false
  )
  const valueUsd = finiteNumber(params.value_usd)
  if (valueUsd !== undefined) pixelAddPaymentInfo(valueUsd)
}

/**
 * `?onrampSuccess` was handled, before the auto-mint. Always sends: this is
 * not a CITIZEN_SIGNUP_STEPS name, so a step ref that already saw other
 * events must not swallow it. `success` is true when a cached checkout is
 * present to resume. `onramp_provider` is omitted only when it was not stored
 * before the redirect (storage blocked).
 */
export function trackCitizenOnrampReturned(params: {
  success: boolean
  onramp_provider?: OnrampProviderName | null
}) {
  const provider =
    params.onramp_provider === 'card' ||
    params.onramp_provider === 'coinbase' ||
    params.onramp_provider === 'moonpay'
      ? params.onramp_provider
      : undefined
  sendEvent(
    'citizen_signup_onramp_returned',
    {
      plan: 'citizen',
      success: params.success === true,
      ...(provider ? { onramp_provider: provider } : {}),
      ...gaDebugParam(),
    },
    false
  )
}

/** Once per page load for each citizenship landing angle. */
export function trackCitizenshipLandingView(angle: string) {
  if (typeof window === 'undefined') return
  const safe = safeAngle(angle) || 'default'
  if (citizenshipLandingViews.has(safe)) return
  citizenshipLandingViews.add(safe)
  const entry = storedEntryPath() || rememberEntryPath(safeLocation().pathname)
  sendEvent(
    'citizenship_landing_view',
    { angle: safe, entry_path: entry, ...gaDebugParam() },
    false
  )
}

export function normalizeWalletType(raw: string | null | undefined): string {
  const compact = (raw || '').toLowerCase().replace(/[\s-]+/g, '_')
  if (!compact) return 'unknown'
  if (compact === 'privy' || compact.includes('embedded')) return 'embedded'
  if (compact === 'coinbase_wallet' || compact === 'coinbase') return 'coinbase'
  if (compact.includes('walletconnect') || compact === 'wallet_connect') return 'walletconnect'
  if (compact === 'metamask') return 'metamask'
  return compact
}

export function trackWalletConnect(walletType: string | null | undefined) {
  sendEvent('wallet_connect', { wallet_type: normalizeWalletType(walletType) }, false)
}

type MembershipEvidence = {
  receipt: unknown
  /** Member's confirmed call value excluding gas/bridge fees, never the displayed price. */
  memberWei?: bigint
}

function membershipSettlement(
  { receipt, memberWei }: MembershipEvidence,
  mintType?: MintType
): 'paid' | 'included' | 'unknown' {
  if (mintType === 'sponsored') return 'included'
  const result = receipt as { status?: unknown; memberSettlement?: unknown } | null
  if (result?.status !== 'success' || !transactionIdFromReceipt(receipt)) return 'unknown'
  if (result.memberSettlement === 'included') return 'included'
  // Relayer spend isn't member spend. Only the server knows if a discount
  // transfer was accepted, including when eligibility changed after a quote.
  if (mintType === 'discount') {
    return result.memberSettlement === 'paid' ? 'paid' : 'unknown'
  }
  if (typeof memberWei !== 'bigint' || memberWei < BigInt(0)) return 'unknown'
  return memberWei > BigInt(0) ? 'paid' : 'included'
}

/** A conversion count, not a revenue ledger. Checkout includes non-treasury
 * spend and a browser FX quote is not evidence of USD settlement. */
export function trackMintSuccess(
  params: MembershipEvidence & {
    plan: AnalyticsPlan
    payment_method: PaymentMethod
    mint_type?: MintType
  }
) {
  const transactionId = transactionIdFromReceipt(params.receipt)
  const settlement = membershipSettlement(params, params.mint_type)
  const citizen = params.plan === 'citizen'
  const shared = {
    settlement,
    membership_action: 'acquisition',
    ...(transactionId ? { transaction_id: transactionId } : {}),
    ...(settlement === 'paid' ? { payment_method: params.payment_method } : {}),
    ...(params.mint_type && (params.mint_type !== 'paid' || settlement === 'paid')
      ? { mint_type: params.mint_type }
      : {}),
    ...gaDebugParam(),
  }
  sendEvent(
    citizen ? 'citizen_mint_success' : 'team_mint_success',
    { plan: params.plan, ...shared },
    true
  )
  if (settlement !== 'paid' || !transactionId) return
  if (citizen) pixelPurchase(transactionId)
  sendEvent(
    'purchase',
    {
      ...shared,
      items: [{ item_id: params.plan, item_name: citizen ? 'Citizenship' : 'Team' }],
    },
    true
  )
}

export function trackMissionContribution(params: {
  mission_id: string
  value_eth: number
  value: number
  transaction_id?: string
  payment_method: PaymentMethod
}) {
  const valueEth = finiteNumber(params.value_eth)
  const value = finiteNumber(params.value)
  if (valueEth === undefined || value === undefined || !params.mission_id) return
  const transactionId =
    params.transaction_id && TX_HASH.test(params.transaction_id) ? params.transaction_id : undefined
  sendEvent(
    'mission_contribution',
    {
      mission_id: params.mission_id,
      value_eth: valueEth,
      value,
      currency: 'USD',
      payment_method: params.payment_method,
      ...(transactionId ? { transaction_id: transactionId } : {}),
    },
    false
  )
}

export function trackSignUp(params: { cta_location: string }) {
  if (!params.cta_location) return
  sendEvent('sign_up', { method: 'kit', cta_location: params.cta_location }, false)
}

export function trackExtendCitizenshipOpen(params: { surface: string }) {
  if (!params.surface) return
  sendEvent('extend_citizenship_open', { plan: 'citizen', surface: params.surface }, true)
}

export function trackExtendCitizenshipSubmit(params: {
  years: number
  value_eth?: number
  value?: number
}) {
  const years = finiteNumber(params.years)
  if (years === undefined || years < 1) return
  const valueEth = finiteNumber(params.value_eth)
  const value = finiteNumber(params.value)
  sendEvent(
    'extend_citizenship_submit',
    {
      plan: 'citizen',
      years,
      ...(valueEth !== undefined ? { value_eth: valueEth } : {}),
      ...(value !== undefined ? { currency: 'USD', value } : {}),
    },
    true
  )
}

export function trackExtendCitizenshipSuccess(params: MembershipEvidence & { years: number }) {
  const years = finiteNumber(params.years)
  if (years === undefined || years < 1) return
  const transactionId = transactionIdFromReceipt(params.receipt)
  sendEvent(
    'extend_citizenship_success',
    {
      plan: 'citizen',
      years,
      membership_action: 'renewal',
      settlement: membershipSettlement(params),
      ...(transactionId ? { transaction_id: transactionId } : {}),
    },
    true
  )
}

export function trackExtendCitizenshipError(params: { error_type: string; step: string }) {
  if (!params.error_type || !params.step) return
  sendEvent(
    'extend_citizenship_error',
    { plan: 'citizen', error_type: params.error_type, step: params.step },
    true
  )
}

export function trackMintError(params: {
  plan?: AnalyticsPlan
  mission_id?: string
  error_type: string
  step: string
  mint_type?: MintType
  payment_method?: PaymentMethod
}) {
  if (!params.error_type || !params.step) return
  sendEvent(
    'mint_error',
    {
      ...(params.plan ? { plan: params.plan } : {}),
      ...(params.mission_id ? { mission_id: params.mission_id } : {}),
      error_type: params.error_type,
      step: params.step,
      ...(params.mint_type ? { mint_type: params.mint_type } : {}),
      ...(params.payment_method ? { payment_method: params.payment_method } : {}),
      ...gaDebugParam(),
    },
    true
  )
}

export function classifyMintError(error: unknown): string {
  const err = (error || {}) as {
    message?: string
    shortMessage?: string
    reason?: string
    code?: number | string
  }
  const raw = `${err.shortMessage || ''} ${err.reason || ''} ${err.message || ''}`.toLowerCase()
  if (
    err.code === 4001 ||
    err.code === 'ACTION_REJECTED' ||
    raw.includes('user rejected') ||
    raw.includes('user denied') ||
    raw.includes('rejected the request')
  ) {
    return 'rejected'
  }
  if (raw.includes('insufficient')) return 'insufficient_funds'
  if (raw.includes('declin')) return 'card_declined'
  if (
    raw.includes('network') ||
    raw.includes('timeout') ||
    raw.includes('timed out') ||
    raw.includes('failed to fetch') ||
    raw.includes('buffer')
  ) {
    return 'network'
  }
  return 'unknown'
}

export type ProposalVoteStage = 'senate' | 'member'
export type ProposalVoteSurface = 'projects_list' | 'proposal_page' | 'modal'

/**
 * Pathname only: no query, no hash, no trailing slash. Event parameter values
 * are capped at 100 characters. Null when the input is not a site path.
 */
export function normalizePathname(input: string | null | undefined): string | null {
  if (input == null) return null
  let raw = String(input).trim()
  if (
    !raw ||
    raw.startsWith('#') ||
    raw.toLowerCase().startsWith('javascript:') ||
    raw.toLowerCase().startsWith('mailto:')
  ) {
    return null
  }
  try {
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) {
      const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw)
      raw = `${url.pathname}${url.search}`
    }
  } catch {
    return null
  }
  const pathOnly = raw.split('#')[0].split('?')[0]
  if (!pathOnly.startsWith('/') || pathOnly.includes('@') || pathOnly.includes('\\')) return null
  let path = pathOnly
  if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '') || '/'
  if (path.length > ENTRY_PATH_MAX) path = path.slice(0, ENTRY_PATH_MAX)
  return path
}

/** /moonbase and anything nested under it. /moonbases is a different route. */
export function isMoonbasePath(pathname: string | null | undefined): boolean {
  const path = normalizePathname(pathname)
  return path === '/moonbase' || Boolean(path && path.startsWith('/moonbase/'))
}

function browserSession(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    if (typeof window.sessionStorage.getItem !== 'function') return null
    return window.sessionStorage
  } catch {
    return null
  }
}

function readKey(storage: Storage | null, key: string): string | null {
  if (!storage) return null
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

function writeKey(storage: Storage | null, key: string, value: string) {
  if (!storage) return
  try {
    storage.setItem(key, value)
  } catch {
    // Private mode can reject the write. Callers still have an in-memory guard.
  }
}

/**
 * First pathname of this tab. Later calls keep the original value, so a
 * prediction made after leaving /moonbase still reports that entry.
 */
export function rememberEntryPath(pathname: string, storage?: Storage | null): string {
  const store = storage === undefined ? browserSession() : storage
  const existing = normalizePathname(readKey(store, ENTRY_PATH_STORAGE_KEY))
  if (existing) return existing
  const next = normalizePathname(pathname) || '/'
  writeKey(store, ENTRY_PATH_STORAGE_KEY, next)
  return next
}

export function storedEntryPath(storage?: Storage | null): string | null {
  const store = storage === undefined ? browserSession() : storage
  return normalizePathname(readKey(store, ENTRY_PATH_STORAGE_KEY))
}

function safeLocation(): { hostname: string; search: string; pathname: string } {
  try {
    if (typeof window === 'undefined' || !window.location) {
      return { hostname: '', search: '', pathname: '/' }
    }
    return {
      hostname: window.location.hostname || '',
      search: window.location.search || '',
      pathname: window.location.pathname || '/',
    }
  } catch {
    return { hostname: '', search: '', pathname: '/' }
  }
}

/** DebugView on localhost, a Vercel preview, or an explicit ?ga_debug=1. */
export function gaDebugEnabled(loc?: { hostname?: string; search?: string } | null): boolean {
  const hostname = (loc?.hostname ?? safeLocation().hostname).toLowerCase()
  const search = loc?.search ?? safeLocation().search
  try {
    if (new URLSearchParams(search).get('ga_debug') === '1') return true
  } catch {
    return false
  }
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.vercel.app')
}

function gaDebugParam(): Record<string, unknown> {
  return gaDebugEnabled() ? { debug_mode: true } : {}
}

function browserPageBits(): { href?: string; origin?: string; pathname?: string } {
  try {
    if (typeof window === 'undefined' || !window.location) return {}
    const loc = window.location
    return {
      href: typeof loc.href === 'string' ? loc.href : undefined,
      origin: typeof loc.origin === 'string' ? loc.origin : undefined,
      pathname: typeof loc.pathname === 'string' ? loc.pathname : undefined,
    }
  } catch {
    return {}
  }
}

/**
 * Absolute URL whose path is /moonbase (query and hash stripped). GA4 derives
 * the pagePath dimension from page_location. A full URL stuffed into a custom
 * page_path, or a hit flushed after the route changed, would miss
 * pagePath BEGINS_WITH /moonbase.
 */
export function moonbaseEngagedPageLocation(
  loc:
    | {
        href?: string
        origin?: string
        pathname?: string
      }
    | null
    | undefined
): string | undefined {
  if (!loc) return undefined
  let pathname = loc.pathname || ''
  let origin = loc.origin || ''
  if (loc.href) {
    try {
      const url = new URL(loc.href)
      pathname = url.pathname
      origin = url.origin
    } catch {
      // Relative or unparseable. Use the pieces below when they are present.
    }
  }
  const path = normalizePathname(pathname)
  if (!path || !isMoonbasePath(path)) return undefined
  if (!/^https?:\/\//i.test(origin)) return undefined
  return `${origin}${path}`
}

function readStoredAnalyticsConsent(): 'granted' | 'denied' | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const stored = window.localStorage.getItem('cookie_consent')
    if (stored === 'true') return 'granted'
    if (stored === 'false') return 'denied'
  } catch {
    // Private mode can throw. Treat that as no stored choice.
  }
  return null
}

function armConsentHoldFallback() {
  clearConsentHoldTimer()
  if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return
  consentHoldTimer = window.setTimeout(() => {
    consentHoldTimer = null
    if (!moonbaseEngagedHeld || consentGate === 'prompt') return
    moonbaseEngagedHeld = false
    deliverMoonbaseEngaged()
  }, CONSENT_HOLD_MS)
}

/**
 * CookieBanner reports the banner. Until that report, or a stored choice, the
 * hit stays queued: a canvas tap often happens before the country lookup, and
 * this event only sends once. 'prompt' keeps waiting for the choice.
 * 'passthrough' is a failed lookup: send and let the regional default decide.
 * An explicit denial is forwarded once and never upgraded to granted.
 */
/** The banner's last consent signal for this page load ('unknown' before any). */
export function analyticsConsentGate(): typeof consentGate {
  return consentGate
}

export function reportAnalyticsConsent(signal: 'granted' | 'denied' | 'prompt' | 'passthrough') {
  consentGate = signal
  if (signal === 'prompt') {
    clearConsentHoldTimer()
    return
  }
  if (!moonbaseEngagedHeld) return
  clearConsentHoldTimer()
  moonbaseEngagedHeld = false
  deliverMoonbaseEngaged()
}

function moonbaseConsentReady(): boolean {
  if (readStoredAnalyticsConsent()) return true
  return consentGate === 'granted' || consentGate === 'denied' || consentGate === 'passthrough'
}

function deliverMoonbaseEngaged() {
  writeKey(browserSession(), MOONBASE_ENGAGED_STORAGE_KEY, '1')
  const params: Record<string, unknown> = { ...gaDebugParam() }
  if (moonbaseEngagedLocation) params.page_location = moonbaseEngagedLocation
  sendEvent('moonbase_engaged', params, false)
}

/**
 * Once per tab, after 10 seconds visible on /moonbase or the first 3D
 * interaction. MoonbaseEngagement decides when. This only sends.
 * page_location is captured here, while the route is still /moonbase.
 */
export function trackMoonbaseEngaged() {
  if (typeof window === 'undefined' || moonbaseEngagedSent) return
  const store = browserSession()
  if (readKey(store, MOONBASE_ENGAGED_STORAGE_KEY) === '1') {
    moonbaseEngagedSent = true
    return
  }
  moonbaseEngagedSent = true
  moonbaseEngagedLocation = moonbaseEngagedPageLocation(browserPageBits())
  if (!moonbaseConsentReady()) {
    moonbaseEngagedHeld = true
    if (consentGate === 'unknown') armConsentHoldFallback()
    return
  }
  deliverMoonbaseEngaged()
}

export type TouchdownEventName =
  | 'touchdown_start'
  | 'touchdown_end'
  | 'touchdown_share'
  | 'touchdown_odds_click'
  | 'touchdown_moonbase_click'
  | 'touchdown_retry'

/**
 * Touchdown game events (/touchdown). Params are game telemetry only: mode,
 * outcome, score, distance, speed, fuel, share method. Never a nickname.
 */
export function trackTouchdown(
  name: TouchdownEventName,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === 'undefined') return
  sendEvent(name, { ...params, ...gaDebugParam() }, false)
}

export type MyMoonbaseEventName =
  | 'my_moonbase_place'
  | 'my_moonbase_road'
  | 'my_moonbase_predict_open'
  | 'my_moonbase_operations_open'
  | 'my_moonbase_overlay'
  | 'my_moonbase_operational'
  | 'my_moonbase_guide_action'
  | 'my_moonbase_score_open'
  | 'my_moonbase_leaderboard_join'
  | 'my_moonbase_leaderboard_visit'
  | 'my_moonbase_leaderboard_view'
  | 'my_moonbase_leaderboard_cta'
  | 'my_moonbase_rank_open'
  | 'my_moonbase_rank_up'
  | 'my_moonbase_share_open'
  | 'my_moonbase_share'
  | 'my_moonbase_visit'
  | 'my_moonbase_visit_cta'

/**
 * My Moonbase builder and shared-base events (/moonbase/mine, /moonbase/base/<id>). Params are
 * counts and choices only: item kind, share method, Operational %, Base Score. Never a base name, a share
 * id or a wallet.
 */
export function trackMyMoonbase(
  name: MyMoonbaseEventName,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === 'undefined') return
  sendEvent(name, { ...params, ...gaDebugParam() }, false)
}

export type CatchEventName =
  | 'catch_start'
  | 'catch_end'
  | 'catch_share'
  | 'catch_odds_click'
  | 'catch_moonbase_click'
  | 'catch_touchdown_click'
  | 'catch_retry'

/**
 * Starship Catch game events (/starship), mirroring Touchdown's. Params are game telemetry
 * only: mode, outcome, score, speed, fuel, share method. Never a nickname.
 */
export function trackCatch(
  name: CatchEventName,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === 'undefined') return
  sendEvent(name, { ...params, ...gaDebugParam() }, false)
}

export type FirstTracksEventName =
  | 'first_tracks_start'
  | 'first_tracks_end'
  | 'first_tracks_share'
  | 'first_tracks_odds_click'
  | 'first_tracks_moonbase_click'
  | 'first_tracks_game_click'
  | 'first_tracks_retry'

/**
 * Lunar Rover: First Tracks game events (/rover), mirroring Touchdown's and Catch's. Params are
 * game telemetry only: mode, outcome, score, targets, metres, share method. Never a nickname.
 */
export function trackFirstTracks(
  name: FirstTracksEventName,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === 'undefined') return
  sendEvent(name, { ...params, ...gaDebugParam() }, false)
}

/**
 * After a prediction write confirms. entry_path is the tab's first pathname.
 * Repeating a prediction sends again; reports that count people dedupe them.
 */
export function trackForecastSubmitted() {
  if (typeof window === 'undefined') return
  const entry = storedEntryPath() || rememberEntryPath(safeLocation().pathname)
  sendEvent('forecast_submitted', { entry_path: entry, ...gaDebugParam() }, false)
}

export type ExternalMarketSourceParam = 'polymarket' | 'kalshi' | 'manifold'

/**
 * The /deprize External Markets section scrolled into view (once per page view). Params are
 * card counts per source.
 */
export function trackExternalMarketsView(
  counts: Partial<Record<ExternalMarketSourceParam, number>>
) {
  if (typeof window === 'undefined') return
  const entry = storedEntryPath() || rememberEntryPath(safeLocation().pathname)
  sendEvent(
    'external_markets_view',
    {
      polymarket_count: counts.polymarket ?? 0,
      kalshi_count: counts.kalshi ?? 0,
      manifold_count: counts.manifold ?? 0,
      entry_path: entry,
      ...gaDebugParam(),
    },
    false
  )
}

/**
 * A card in the /deprize External Markets section was clicked (opens the venue in a new tab).
 * market_source, not `source`: GA4 reads a `source` event param as traffic-source attribution.
 * market_id is the venue's public slug or ticker; position is the 1-based card slot.
 */
export function trackExternalMarketClick(params: {
  market_source: ExternalMarketSourceParam
  market_id: string
  position: number
}) {
  if (typeof window === 'undefined') return
  if (!params.market_id) return
  const entry = storedEntryPath() || rememberEntryPath(safeLocation().pathname)
  sendEvent(
    'external_market_click',
    {
      market_source: params.market_source,
      market_id: params.market_id.slice(0, 100),
      position: params.position,
      entry_path: entry,
      ...gaDebugParam(),
    },
    false
  )
}

export type ForecastShareMethod = 'x' | 'copy'

/**
 * After a free forecast, the visitor shares the page. Consent mode and the
 * internal traffic_type cookie stay on the gtag config, the same path as
 * forecast_submitted. Params are the channel and the tab's first pathname.
 */
export function trackForecastShared(method: ForecastShareMethod) {
  if (typeof window === 'undefined') return
  if (method !== 'x' && method !== 'copy') return
  const entry = storedEntryPath() || rememberEntryPath(safeLocation().pathname)
  sendEvent('forecast_shared', { method, entry_path: entry, ...gaDebugParam() }, false)
}

export function trackProposalVote(
  proposalId: string | number | null | undefined,
  context?: {
    vote_stage?: ProposalVoteStage
    surface?: ProposalVoteSurface
  }
) {
  if (proposalId === undefined || proposalId === null || proposalId === '') return
  sendEvent(
    'proposal_vote',
    {
      proposal_id: String(proposalId),
      ...(context?.vote_stage ? { vote_stage: context.vote_stage } : {}),
      ...(context?.surface ? { surface: context.surface } : {}),
    },
    false
  )
}

export function setIsCitizen(isCitizen: boolean) {
  callGtag('set', 'user_properties', { is_citizen: isCitizen ? 'true' : 'false' })
}

export function planForJoinHref(href: string | null | undefined): AnalyticsPlan | null {
  const path = pathnameFromHref(href || '')
  if (path === '/team') return 'team'
  if (path === '/join' || path === '/citizen') return 'citizen'
  return null
}

export function ctaLocationFromContext(context: {
  explicit?: string | null
  pathname?: string
  inFooter?: boolean
  inNav?: boolean
  inHero?: boolean
}): string {
  const explicit = (context.explicit || '').trim()
  if (explicit) return explicit
  const pathname = context.pathname || ''
  if (pathname === '/linktree') return 'linktree'
  if (pathname === '/mission/4' || pathname === '/frank') return 'mission4'
  if (context.inFooter) return 'footer'
  if (context.inNav) return 'nav'
  if (context.inHero) return 'hero'
  return 'page'
}

export function joinCtaParams(
  href: string | null | undefined,
  context: {
    explicit?: string | null
    pathname?: string
    inFooter?: boolean
    inNav?: boolean
    inHero?: boolean
  }
): { cta_location: string; plan: AnalyticsPlan } | null {
  const plan = planForJoinHref(href)
  if (!plan) return null
  return { plan, cta_location: ctaLocationFromContext(context) }
}

function pathnameFromHref(href: string): string | null {
  const trimmed = href.trim()
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.toLowerCase().startsWith('mailto:') ||
    trimmed.toLowerCase().startsWith('javascript:')
  ) {
    return null
  }
  let path = trimmed
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('//')) {
    try {
      const url = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed)
      const host = url.hostname.toLowerCase()
      if (host !== 'moondao.com' && host !== 'www.moondao.com') return null
      path = url.pathname
    } catch {
      return null
    }
  } else {
    path = trimmed.split('#')[0].split('?')[0]
  }
  if (!path.startsWith('/')) return null
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1)
  return path
}

/** Capture clicks on anchors whose path is /join, /citizen, or /team. */
export function bindJoinCtaClicks(doc: Document = document): () => void {
  if (typeof doc === 'undefined' || typeof doc.addEventListener !== 'function') {
    return () => {}
  }
  const onClick = (event: Event) => {
    const node = event.target
    if (!node || !(node instanceof Element)) return
    const anchor = node.closest('a')
    if (!anchor) return
    const href = anchor.getAttribute('href')
    const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
    const marked = anchor.closest('[data-cta-location]')
    const params = joinCtaParams(href, {
      explicit: marked?.getAttribute('data-cta-location'),
      pathname,
      inFooter: Boolean(anchor.closest('footer, #expanded-menu')),
      inNav: Boolean(anchor.closest('nav, header')),
      inHero: Boolean(anchor.closest('#hero-section, [data-hero]')),
    })
    if (!params) return
    const angle = anchor.closest('[data-cta-angle]')?.getAttribute('data-cta-angle')
    trackJoinCtaClick(angle ? { ...params, angle } : params)
  }
  doc.addEventListener('click', onClick, true)
  return () => doc.removeEventListener('click', onClick, true)
}

/**
 * Query tokens that must not reach GA4. Match a whole token, so utm_source
 * and utm_campaign stay. `e-mail` splits into `e` and `mail`.
 */
export const PII_QUERY_TOKENS = [
  'email',
  'mail',
  'name',
  'firstname',
  'lastname',
  'fullname',
  'username',
  'phone',
  'phonenumber',
  'tel',
  'mobile',
  'telephone',
  'address',
  'referredby',
] as const

const PII_QUERY_TOKEN_SET = new Set<string>(PII_QUERY_TOKENS)

export function isPiiQueryKey(key: string): boolean {
  const parts = key
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return parts.some((part) => PII_QUERY_TOKEN_SET.has(part))
}

/** Drop email, name, phone, and similar query params. Keep campaign params. */
export function stripPiiSearch(search: string): string {
  const raw = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(raw)
  const drop: string[] = []
  params.forEach((_, key) => {
    if (isPiiQueryKey(key)) drop.push(key)
  })
  for (const key of drop) params.delete(key)
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export function stripPiiFromUrl(url: string, base: string): string {
  try {
    const parsed = new URL(url, base)
    const search = stripPiiSearch(parsed.search)
    const next = `${parsed.pathname}${search}${parsed.hash}`
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return `${parsed.origin}${next}`
    return next
  } catch {
    return url
  }
}

/**
 * Runs in the document head, before Next.js reads the URL.
 * A later replaceState (after Next has captured the query) leaves the pages
 * router uninitialized, so this snippet is the one that removes email and
 * similar params from the landing URL.
 */
export function buildPiiStripScript(): string {
  const piiTokens = JSON.stringify([...PII_QUERY_TOKENS])
  return `(function(){try{
    var loc = window.location || {};
    var search = loc.search || '';
    var params = new URLSearchParams(search.charAt(0) === '?' ? search.slice(1) : search);
    // Strip before either analytics provider can see the landing URL.
    var refs = params.getAll('referredBy');
    if (${REFERRAL_PATH}.test(loc.pathname) && refs.length === 1 && ${REFERRAL_ADDRESS}.test(refs[0])) {
      window.__mdCitizenReferral = refs[0];
    }
    var piiTokens = ${piiTokens};
    var isPiiKey = function (key) {
      var parts = String(key).toLowerCase().split(/[^a-z0-9]+/);
      for (var i = 0; i < parts.length; i++) {
        if (piiTokens.indexOf(parts[i]) !== -1) return true;
      }
      return false;
    };
    var keys = [];
    params.forEach(function (_value, key) { keys.push(key); });
    var changed = false;
    for (var k = 0; k < keys.length; k++) {
      if (isPiiKey(keys[k])) { params.delete(keys[k]); changed = true; }
    }
    if (!changed) return;
    var qs = params.toString();
    var next = (loc.pathname || '/') + (qs ? '?' + qs : '') + (loc.hash || '');
    var nativeReplace = window.__mdNativeHistory && window.__mdNativeHistory.replaceState;
    var replace = nativeReplace || (window.history && window.history.replaceState);
    if (replace) replace.call(window.history, window.history ? window.history.state : null, '', next);
  }catch(e){}})();`
}

export function cleanHistoryTarget(url: unknown, base?: string): unknown {
  if (typeof url !== 'string' || !url) return url
  const origin =
    base || (typeof window !== 'undefined' ? window.location.origin : 'https://moondao.com')
  return stripPiiFromUrl(url, origin)
}

type NativeHistory = {
  pushState: History['pushState']
  replaceState: History['replaceState']
}

type GuardedHistory = History['pushState'] & { __mdGuarded?: boolean }

function historyOrigin(): string {
  try {
    return window.location.origin || 'https://moondao.com'
  } catch {
    return 'https://moondao.com'
  }
}

/**
 * Wrap history so PII query params are removed before Enhanced Measurement
 * sees the URL. Shallow Next.js updates call the original method, so they
 * do not add a page view. This does not send its own page view.
 */
export function installGa4HistoryGuards(): void {
  if (typeof window === 'undefined' || !window.history) return
  const host = window as Window & { __mdNativeHistory?: NativeHistory }
  if (!host.__mdNativeHistory) {
    host.__mdNativeHistory = {
      pushState: window.history.pushState.bind(window.history),
      replaceState: window.history.replaceState.bind(window.history),
    }
  }
  const native = host.__mdNativeHistory
  const currentPush = window.history.pushState as GuardedHistory
  const currentReplace = window.history.replaceState as GuardedHistory
  if (currentPush.__mdGuarded && currentReplace.__mdGuarded) return

  const origin = historyOrigin()
  window.history.pushState = guardHistory(currentPush, native.pushState, origin)
  window.history.replaceState = guardHistory(currentReplace, native.replaceState, origin)
}

function guardHistory(
  wrapped: History['pushState'],
  nativeFn: History['pushState'],
  origin: string
): History['pushState'] {
  function guarded(this: History, state: unknown, title: string, url?: string | URL | null) {
    const raw = typeof url === 'string' ? url : url ? String(url) : url
    const clean = cleanHistoryTarget(raw, origin)
    const options =
      state && typeof state === 'object'
        ? (state as { options?: { shallow?: boolean } }).options
        : undefined
    if (options && options.shallow === true) {
      return nativeFn.call(window.history, state, title, clean as string | URL | null | undefined)
    }
    return wrapped.call(window.history, state, title, clean as string | URL | null | undefined)
  }
  ;(guarded as GuardedHistory).__mdGuarded = true
  return guarded as History['pushState']
}

/**
 * Inline snippet: consent defaults, then one gtag config (default send_page_view, once).
 * Exempt regions (US and territories) start granted. Everyone else starts denied.
 * A stored cookie_consent choice, the same 'true' / 'false' strings CookieBanner
 * writes with JSON.stringify, is applied before config so the landing page_view
 * is not sent as a cookieless ping for someone who already chose.
 * Does not set page_path, so the hit keeps location.search (the "?" ).
 * Email and similar params are removed by buildPiiStripScript in the document
 * head, before this config runs and before Next.js reads the URL.
 * Enhanced Measurement then records later history changes. Shallow updates are
 * left to installGa4HistoryGuards, which calls the original history method.
 * `?internal=1` sets a cookie; the cookie adds traffic_type internal.
 */
export function buildGtagInitScript(measurementId: string): string {
  const id = safeMeasurementId(measurementId)
  const regions = JSON.stringify([...COOKIE_CONSENT_EXEMPT_REGIONS])
  return `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('consent', 'default', { 'analytics_storage': 'granted', 'region': ${regions} });
    gtag('consent', 'default', { 'analytics_storage': 'denied', 'wait_for_update': 500 });
    try {
      var cc = localStorage.getItem('cookie_consent');
      if (cc === 'true') gtag('consent', 'update', { 'analytics_storage': 'granted' });
      else if (cc === 'false') gtag('consent', 'update', { 'analytics_storage': 'denied' });
    } catch (e) {}
    try {
      var search = (window.location && window.location.search) || '';
      if (new URLSearchParams(search).get('${INTERNAL_QUERY_PARAM}') === '1') {
        document.cookie = '${INTERNAL_COOKIE_NAME}=1; Path=/; Max-Age=31536000; SameSite=Lax';
      }
    } catch (e) {}
    var config = {};
    if ((document.cookie || '').split(';').some(function (part) {
      return part.trim() === '${INTERNAL_COOKIE_NAME}=1';
    })) {
      config.traffic_type = 'internal';
    }
    gtag('config', '${id}', config);
  `
}
