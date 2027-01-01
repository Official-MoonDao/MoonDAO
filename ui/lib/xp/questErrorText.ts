/** Longer than this is a stack trace or a wallet dump, not a sentence for a person. */
const LONGEST_SENTENCE = 140

/** Reasons meant for us: failed requests, missing settings, addresses and stack traces. */
const TECHNICAL =
  /HTTP \d{3}|fetch|network|(internal|API) error|time(d )?out|configured|missing|verifier|invalid|not allowed|0x[0-9a-f]{8}|\n/i

/** The raw reason a quest check or claim failed, in words that say what to do next. */
export function questErrorText(error: string): string {
  if (error.includes('ERC20: transfer amount exceeds balance')) {
    return 'The reward pool is out of MOONEY right now. Try again later, or contact support.'
  }
  if (error.includes('No GitHub account linked')) {
    return 'Link your GitHub account so we can check this quest.'
  }
  if (/user not found|no wallet addresses/i.test(error)) {
    return "We couldn't find your account. Sign out, sign in again, then try once more."
  }
  if (TECHNICAL.test(error) || error.length > LONGEST_SENTENCE) {
    return "That didn't work. Wait a minute, then try again, or contact support."
  }
  return error
}
