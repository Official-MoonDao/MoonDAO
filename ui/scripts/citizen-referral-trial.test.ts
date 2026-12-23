import { expect } from 'chai'
import {
  buildReferralRecord,
  canRefer,
  decideReferral,
  emailFromPrivyRecord,
  hasPaidForYear,
  citizenIdFromSlug,
  inviteLink,
  inviteSlug,
  referralRewardWei,
  referralToken,
  referrerFromToken,
  REFERRAL_WINDOW_SECONDS,
  summarizeReferral,
} from '../lib/citizen/referralTrial'
import { renderInviteCardSvg } from '../lib/og/inviteCard'
import { serverPriorityFee } from '../lib/rpc/eip1559Fees'
import { L2_GAS_BUDGET_WEI, starterGasWei } from '../lib/rpc/gasBudget'

const DAY = 86400
const START = 1_800_000_000
const TRIAL_END = START + 30 * DAY
const REFERRER = '0xAbCdEf0000000000000000000000000000000001'
const PRICE = BigInt('27000029310768000')
const record = buildReferralRecord({
  address: '0x00000000000000000000000000000000000000AA',
  tokenId: '7',
  referrer: REFERRER,
  userId: 'did:privy:1',
  mintedAt: START,
})
const confirmed = { ...record, confirmedAt: START + 60 }
const decide = (over: Partial<Parameters<typeof decideReferral>[0]>) =>
  decideReferral({
    record: confirmed,
    nowSeconds: START + 10 * DAY,
    expiresAt: TRIAL_END,
    onDiscountList: false,
    yearPriceWei: PRICE,
    ...over,
  })

describe('evergreen link', () => {
  it('round-trips the referrer and is stable', () => {
    expect(referrerFromToken(referralToken(REFERRER))).to.equal(REFERRER.toLowerCase())
  })
  it('builds a readable link that resolves by id', () => {
    expect(inviteLink('https://moondao.com/', { id: 42, name: 'Ryan D.' })).to.equal(
      'https://moondao.com/invite/ryan-d-42'
    )
    expect(inviteSlug({ id: 7, name: 'Zoë / Ünal' })).to.equal('zoe-unal-7')
    for (const name of ['', '宇宙', 'Agent 007', '--x--', 'a'.repeat(90)]) {
      expect(citizenIdFromSlug(inviteSlug({ id: 7, name }))).to.equal(7)
    }
    for (const bad of ['', 'ryan', 'ryan42', '42-ryan', '-', '1234567890123']) {
      expect(citizenIdFromSlug(bad)).to.equal(null)
    }
  })
  it('never matches one-time invites or bad wallets', () => {
    for (const bad of [
      undefined,
      null,
      5,
      '',
      'abc',
      'ref-',
      'ref-0x12',
      REFERRER,
      `ref-0x${'0'.repeat(40)}`,
      `xref-${REFERRER}`,
      `ref-${REFERRER}0`,
    ]) {
      expect(referrerFromToken(bad)).to.equal(null)
    }
  })
})

describe('paid for a year', () => {
  const paid = (nowDay: number, expiresAt: number, onDiscountList = false) =>
    hasPaidForYear({
      expiresAt,
      trialEndsAt: TRIAL_END,
      nowSeconds: START + nowDay * DAY,
      onDiscountList,
    })
  it('is false during and after the trial', () => {
    expect(paid(1, TRIAL_END)).to.equal(false)
    expect(paid(60, TRIAL_END)).to.equal(false)
  })
  it('accepts a year bought early or after the trial lapsed', () => {
    expect(paid(5, TRIAL_END + 365 * DAY)).to.equal(true)
    expect(paid(200, START + 200 * DAY + 365 * DAY)).to.equal(true)
  })
  it('still counts when the job runs two weeks late', () => {
    expect(paid(54, START + 40 * DAY + 365 * DAY)).to.equal(true)
  })
  it('rejects a short late renewal that lands a year after the trial', () => {
    expect(paid(394, START + 395 * DAY)).to.equal(false)
  })
  it('rejects the free year kept by revoking the approval', () => {
    expect(paid(0, START + 365 * DAY)).to.equal(false)
  })
  it('rejects a wallet that can renew for free', () => {
    expect(paid(5, TRIAL_END + 365 * DAY, true)).to.equal(false)
  })
})

describe('referral decision', () => {
  it('waits, then pays half the treasury price', () => {
    expect(decide({})).to.deep.equal({ next: 'wait' })
    expect(decide({ expiresAt: TRIAL_END + 365 * DAY })).to.deep.equal({
      next: 'due',
      rewardWei: BigInt('13500014655384000'),
    })
  })
  it('closes only after the window', () => {
    expect(decide({ nowSeconds: START + REFERRAL_WINDOW_SECONDS }).next).to.equal('wait')
    expect(decide({ nowSeconds: START + REFERRAL_WINDOW_SECONDS + 1 }).next).to.equal('close')
  })
  it('holds a missing or oversized price for a person', () => {
    const expiresAt = TRIAL_END + 365 * DAY
    expect(decide({ expiresAt, yearPriceWei: BigInt(0) }).next).to.equal('review')
    expect(decide({ expiresAt, yearPriceWei: BigInt(10) ** BigInt(18) }).next).to.equal('review')
    expect(referralRewardWei(BigInt(-1))).to.equal(BigInt(0))
  })
})

describe('referrer view', () => {
  const at = (status: any, now = START) =>
    summarizeReferral({ status, trialEndsAt: TRIAL_END }, now)
  it('follows the referral', () => {
    expect(at('open')).to.equal('trial')
    expect(at('open', TRIAL_END)).to.equal('ended')
    expect(at('closed')).to.equal('ended')
    for (const s of ['due', 'sending', 'failed', 'review']) expect(at(s)).to.equal('pending')
    expect(at('paid')).to.equal('paid')
  })
  it('finds a sign-in email', () => {
    expect(
      emailFromPrivyRecord({
        linked_accounts: [
          { type: 'google_oauth', email: 'g@x.com' },
          { type: 'email', address: 'Me@X.com' },
        ],
      })
    ).to.equal('me@x.com')
    expect(
      emailFromPrivyRecord({ linked_accounts: [{ type: 'wallet', address: REFERRER }] })
    ).to.equal(null)
  })
})

describe('who can refer', () => {
  it('includes lapsed members, but not strangers or failed reads', () => {
    expect(canRefer('citizen')).to.equal(true)
    expect(canRefer('expired')).to.equal(true)
    expect(canRefer('none')).to.equal(false)
    expect(canRefer('error')).to.equal(false)
  })
})

describe('invite link preview', () => {
  it('escapes the name and draws a photo only when there is one', () => {
    const plain = renderInviteCardSvg({ name: '<b>A & B</b>' })
    expect(plain).to.contain('&lt;b&gt;A &amp; B&lt;/b&gt;')
    expect(plain).to.not.contain('<image')
    const photo = renderInviteCardSvg({ name: 'A', photoDataUri: 'data:image/png;base64,AA' })
    expect(photo).to.contain('data:image/png;base64,AA')
  })
})

describe('trial confirmation', () => {
  it('confirms a 30-day trial that is off the DiscountList, once', () => {
    expect(decide({ record })).to.deep.equal({ next: 'confirm' })
    expect(decide({})).to.deep.equal({ next: 'wait' })
    expect(decide({ record, onDiscountList: true })).to.deep.equal({ next: 'wait' })
    expect(decide({ record, expiresAt: START + 365 * DAY })).to.deep.equal({ next: 'wait' })
    expect(decide({ record, expiresAt: 0 })).to.deep.equal({ next: 'wait' })
  })
  it('sends a long expiry on an unconfirmed trial to a person', () => {
    const expiresAt = TRIAL_END + 365 * DAY
    expect(decide({ expiresAt }).next).to.equal('due')
    expect(decide({ record, expiresAt }).next).to.equal('review')
  })
})

describe('server wallet spending', () => {
  it('tips nothing on Arbitrum', () => {
    const suggested = BigInt(1_500_000_000)
    expect(serverPriorityFee(42161, suggested)).to.equal(BigInt(0))
    expect(serverPriorityFee(11155111, suggested)).to.equal(suggested)
  })
  it('gives starter ETH once', () => {
    expect(starterGasWei(BigInt(0))).to.equal(L2_GAS_BUDGET_WEI)
    expect(starterGasWei(L2_GAS_BUDGET_WEI - BigInt(5_000_000_000_000))).to.equal(BigInt(0))
    expect(starterGasWei(null)).to.equal(BigInt(0))
    expect(starterGasWei(BigInt(100))).to.equal(L2_GAS_BUDGET_WEI - BigInt(100))
  })
})
