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
