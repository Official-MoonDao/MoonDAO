import { expect } from 'chai'
import { questErrorText } from './questErrorText'

describe('quest errors', () => {
  it('says what to do when the reward pool is empty', () => {
    expect(questErrorText('execution reverted: ERC20: transfer amount exceeds balance')).to.match(
      /^The reward pool is out of MOONEY/
    )
  })

  it('asks for a GitHub account, or a new sign-in, when that is the reason', () => {
    expect(questErrorText('No GitHub account linked to your Privy account')).to.match(
      /^Link your GitHub account/
    )
    expect(questErrorText('User not found')).to.match(/Sign out, sign in again/)
  })

  it('never shows a reason written for developers', () => {
    for (const reason of [
      'HTTP 500: ',
      'Internal error',
      'GitHub API error: 403',
      'Oracle env not configured',
      'ORACLE_SIGNER_PK missing',
      'Verifier not found for provided id',
      'Invalid user address',
      'Error - Invalid oracle proof\n\ncontract: 0x1111111111111111111111111111111111111111',
      'x'.repeat(141),
    ]) {
      expect(questErrorText(reason), reason).to.match(/^That didn't work\./)
    }
  })

  it('keeps a short reason written for people', () => {
    expect(questErrorText('You already claimed this quest.')).to.equal(
      'You already claimed this quest.'
    )
  })
})
