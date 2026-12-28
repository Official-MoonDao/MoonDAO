const GENERIC = 'That payment didn’t go through. Try again, or pay another way.'

const EVENT_ERRORS: Record<string, string> = {
  ERROR_CODE_INIT: 'This payment session expired. Try again to start a new one.',
  ERROR_CODE_GUEST_APPLE_PAY_MERCHANT_VALIDATION_TIMEOUT:
    'Apple Pay took too long to respond. Check your connection and try again.',
  ERROR_CODE_GUEST_CARD_SOFT_DECLINED:
    'Your bank declined this card. Try a different debit card, or pay another way.',
  ERROR_CODE_GUEST_CARD_HARD_DECLINED:
    'Your bank declined this card. Try a different debit card, or pay another way.',
  ERROR_CODE_GUEST_CARD_RISK_DECLINED:
    'Coinbase couldn’t approve this card. Try a different card, or pay another way.',
  ERROR_CODE_GUEST_INVALID_CARD:
    'The card or billing address wasn’t accepted. Check both and try again.',
  ERROR_CODE_GUEST_CARD_INSUFFICIENT_BALANCE:
    'This card doesn’t have enough money on it. Try a different card.',
  ERROR_CODE_GUEST_CARD_PREPAID_DECLINED:
    'Prepaid cards aren’t accepted. Use a regular debit card and try again.',
  ERROR_CODE_GUEST_TRANSACTION_LIMIT:
    'This is over your weekly Apple Pay limit with Coinbase. Pay another way to finish now.',
  ERROR_CODE_GUEST_TRANSACTION_COUNT:
    'You’ve reached Coinbase’s limit for paying without an account. Pay another way.',
  ERROR_CODE_GUEST_DAILY_TRANSACTION_COUNT:
    'You’ve reached today’s limit with Coinbase. Pay another way to finish now.',
  ERROR_CODE_INVALID_BILLING_ZIP:
    'The billing ZIP code wasn’t accepted. Check it in Apple Pay and try again.',
  ERROR_CODE_INVALID_BILLING_ADDRESS:
    'The billing address is incomplete. Check it in Apple Pay and try again.',
  ERROR_CODE_INVALID_BILLING_NAME:
    'The cardholder name wasn’t accepted. Check it in Apple Pay and try again.',
  ERROR_CODE_GUEST_TRANSACTION_BUY_FAILED:
    'Coinbase couldn’t complete this payment. Your card won’t be charged. Try again, or pay another way.',
  ERROR_CODE_GUEST_TRANSACTION_SEND_FAILED:
    'Coinbase couldn’t complete this payment and will refund your card. Pay another way.',
  ERROR_CODE_GUEST_TRANSACTION_AVS_VALIDATION_FAILED:
    'The billing address didn’t match your card. You weren’t charged. Check it and try again.',
  ERROR_CODE_GUEST_REGION_MISMATCH: 'Apple Pay isn’t available where you are. Pay another way.',
  ERROR_CODE_GUEST_REGION_FORBIDDEN: 'Apple Pay isn’t available where you are. Pay another way.',
  ERROR_CODE_GUEST_PERMISSION_DENIED: 'Coinbase can’t take this payment. Pay another way.',
  ERROR_CODE_NETWORK_NOT_TRADEABLE: 'Coinbase can’t take this payment here. Pay another way.',
}

const ORDER_ERRORS: Record<string, string> = {
  guest_region_forbidden: EVENT_ERRORS.ERROR_CODE_GUEST_REGION_FORBIDDEN,
  guest_permission_denied: EVENT_ERRORS.ERROR_CODE_GUEST_PERMISSION_DENIED,
  guest_transaction_limit: EVENT_ERRORS.ERROR_CODE_GUEST_TRANSACTION_LIMIT,
  guest_transaction_count: EVENT_ERRORS.ERROR_CODE_GUEST_TRANSACTION_COUNT,
  phone_number_verification_expired:
    'Your phone number needs to be confirmed again. Reload this page, then try again.',
  network_not_tradable: EVENT_ERRORS.ERROR_CODE_NETWORK_NOT_TRADEABLE,
}

/** Plain-language text for an error code sent by Coinbase's embedded payment button. */
export function coinbaseEventErrorMessage(errorCode?: string, fallback = GENERIC): string {
  return (errorCode && EVENT_ERRORS[errorCode]) || fallback
}

/** Plain-language text for an `errorType` returned by /api/coinbase/create-onramp-order. */
export function coinbaseOrderErrorMessage(errorType?: string): string {
  return (
    (errorType && ORDER_ERRORS[errorType]) ||
    'We couldn’t start Apple Pay. You haven’t been charged. Try again, or pay another way.'
  )
}

export type OnrampOtpKind = 'phone' | 'email'
export type OnrampOtpStep = 'send' | 'verify'

const EXPIRED_OTP_RE =
  /\b(?:otp|passcode)\b.*\bexpired\b|\bexpired\b.*\b(?:otp|passcode)\b|(?:(?:^|[:.,;!?-]\s*)|\b(?:the|your|this|that|entered|submitted|provided|verification|login|one-time|sms|email|security|confirmation)\s+)code\s+(?:has\s+|is\s+|was\s+)?expired\b|\bexpired\s+(?:(?:verification|login|one-time|otp|sms|email|security|confirmation)\s+)?code\b/

const INVALID_OTP_RE =
  /\b(?:invalid|incorrect|wrong)\s+(?:(?:verification|login|one-time|otp|sms|email|security|confirmation)\s+)?(?:code|otp|passcode)\b|\binvalid\s+(?:email|phone)\s+and\s+code\b|\b(?:otp|passcode)\s+(?:is\s+)?(?:invalid|incorrect|wrong)\b|(?:(?:^|[:.,;!?-]\s*)|\b(?:the|your|this|that|entered|submitted|provided|verification|login|one-time|sms|email|security|confirmation)\s+)code\s+(?:is\s+)?(?:invalid|incorrect|wrong)\b/

function extractPrivyErrorCode(error: unknown): string {
  if (typeof error === 'string') return error.toLowerCase()
  if (!error || typeof error !== 'object') return ''
  const record = error as {
    privyErrorCode?: unknown
    code?: unknown
    data?: { code?: unknown }
  }
  const code = record.privyErrorCode ?? record.code ?? record.data?.code
  return typeof code === 'string' ? code.toLowerCase() : ''
}

function extractPrivyErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const record = error as {
      message?: unknown
      data?: { message?: unknown; error?: unknown }
    }
    const message = record.message ?? record.data?.message ?? record.data?.error
    if (typeof message === 'string') return message
  }
  return ''
}

/**
 * Plain-language text for Privy OTP send/link errors during Coinbase verification.
 * Maps known Privy error codes and messages so non-OTP failures (such as a phone
 * number already linked to another account) are not misreported as a bad code.
 */
export function privyOtpErrorMessage(
  error: unknown,
  kind: OnrampOtpKind,
  fallback: string,
  step: OnrampOtpStep = 'verify'
): string {
  const code = extractPrivyErrorCode(error)
  const message = extractPrivyErrorMessage(error)
  const lower = message.toLowerCase()

  if (code === 'must_be_authenticated' || /must be authenticated/.test(lower)) {
    return 'Sign in first, then verify your details here.'
  }

  if (
    code === 'linked_to_another_user' ||
    code === 'account_transfer_required' ||
    /already.*(linked|associated|in use|taken).*another|linked_to_another_user|account_transfer_required/.test(
      lower
    )
  ) {
    return kind === 'phone'
      ? 'That phone number is already linked to another MoonDAO account. Sign in with that account, use a different US number, or pay another way.'
      : 'That email is already linked to another MoonDAO account. Sign in with that account, use a different email, or pay another way.'
  }

  if (
    code === 'cannot_link_more_of_type' ||
    /already has (a phone|an email)|cannot_link_more_of_type/.test(lower)
  ) {
    return kind === 'phone'
      ? 'Your account already has a phone number linked. Reload this page and confirm that number instead.'
      : 'Your account already has an email linked. Reload this page and try again.'
  }

  if (code === 'too_many_requests' || /too many|rate limit|\b429\b/.test(lower)) {
    return step === 'send'
      ? 'Too many attempts. Wait a minute, then try again.'
      : 'Too many attempts. Wait a minute, then send a new code.'
  }

  if (
    code === 'invalid_captcha' ||
    code === 'captcha_failure' ||
    code === 'captcha_timeout' ||
    /captcha/.test(lower)
  ) {
    return 'Verification check timed out. Try again.'
  }

  if (code === 'disallowed_plus_email') {
    return 'Emails with a "+" aren’t supported here. Try another email address.'
  }

  if (
    code === 'client_request_timeout' ||
    /network|failed to fetch|timeout|timed out/.test(lower)
  ) {
    return 'We couldn’t reach our verification service. Check your connection and try again.'
  }

  if (step === 'verify') {
    if (
      code === 'expired_code' ||
      code === 'code_expired' ||
      code === 'otp_expired' ||
      code === 'expired_otp' ||
      EXPIRED_OTP_RE.test(lower)
    ) {
      return 'That code expired. Send a new one.'
    }

    if (code === 'invalid_credentials' || INVALID_OTP_RE.test(lower)) {
      return 'That code didn’t match. Check it, or send a new one.'
    }
  }

  return fallback
}
