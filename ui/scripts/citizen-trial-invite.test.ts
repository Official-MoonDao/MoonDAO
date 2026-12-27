/// <reference types="node" />
import { expect } from 'chai'
import fs from 'fs'
import path from 'path'
import { freeMonthHref, withFreeMonth } from '../lib/citizen/freeMonth'
import {
  DAY_SECONDS,
  isFreeMonthTerm,
  MINT_TERM_SECONDS,
  mintedTokenIdFromReceipt,
  planTrialSettlement,
  resolveTrialDays,
  trialOfferLabel,
  trialPlanIsDone,
  trialSeconds,
} from '../lib/citizen/trialInvite'

const MINTED_AT = 1_800_000_000
const CITIZEN = '0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002'
const RECIPIENT = '0x00000000000000000000000000000000000000aa'
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

function topic(addressOrId: string | bigint): string {
  const hex = typeof addressOrId === 'bigint' ? addressOrId.toString(16) : addressOrId.slice(2)
  return `0x${hex.toLowerCase().padStart(64, '0')}`
}

describe('trial term parsing', () => {
  it('treats a missing term as a regular year', () => {
    expect(resolveTrialDays(undefined)).to.equal(null)
    expect(resolveTrialDays(null)).to.equal(null)
    expect(resolveTrialDays('')).to.equal(null)
  })

  it('accepts only the one-month preset', () => {
    expect(resolveTrialDays(30)).to.equal(30)
    expect(resolveTrialDays('30')).to.equal(30)
    expect(resolveTrialDays(7)).to.equal('invalid')
    expect(resolveTrialDays(365)).to.equal('invalid')
    expect(resolveTrialDays('abc')).to.equal('invalid')
  })

  it('labels and sizes the month', () => {
    expect(trialOfferLabel(30)).to.equal('1-month free trial')
    expect(trialSeconds(30)).to.equal(30 * DAY_SECONDS)
  })
})

describe('planTrialSettlement', () => {
  const freeYear = MINTED_AT + MINT_TERM_SECONDS

  it('cancels, renews and delists right after the mint', () => {
    const plan = planTrialSettlement({
      state: { expiresAt: freeYear, onDiscountList: true, operatorApproved: true },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan).to.deep.equal({ cancel: true, renew: true, removeFromDiscountList: true })
  })

  it('only renews and delists after a cancel already landed', () => {
    const plan = planTrialSettlement({
      state: { expiresAt: 0, onDiscountList: true, operatorApproved: true },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan).to.deep.equal({ cancel: false, renew: true, removeFromDiscountList: true })
  })

  it('only delists once the month is set', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: MINTED_AT + trialSeconds(30) + 120,
        onDiscountList: true,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan).to.deep.equal({ cancel: false, renew: false, removeFromDiscountList: true })
  })

  it('is done when the month is set and the wallet is delisted', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: MINTED_AT + trialSeconds(30),
        onDiscountList: false,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(trialPlanIsDone(plan)).to.equal(true)
  })

  it('still delists when the approval was revoked before the cancel', () => {
    const plan = planTrialSettlement({
      state: { expiresAt: freeYear, onDiscountList: true, operatorApproved: false },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan.cancel).to.equal(false)
    expect(plan.renew).to.equal(false)
    expect(plan.removeFromDiscountList).to.equal(true)
    expect(plan.skippedReason).to.equal('approval_revoked')
  })

  it('shortens a free extension made while the wallet is still listed', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: freeYear + MINT_TERM_SECONDS,
        onDiscountList: true,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan).to.deep.equal({ cancel: true, renew: true, removeFromDiscountList: true })
  })

  it('still delists a listed free extension when the approval was revoked', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: freeYear + MINT_TERM_SECONDS,
        onDiscountList: true,
        operatorApproved: false,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan.cancel).to.equal(false)
    expect(plan.renew).to.equal(false)
    expect(plan.removeFromDiscountList).to.equal(true)
    expect(plan.skippedReason).to.equal('approval_revoked')
  })

  it('does not roll a retried trial forward while the delist keeps failing', () => {
    const retryAt = MINTED_AT + 3 * DAY_SECONDS
    const plan = planTrialSettlement({
      state: {
        expiresAt: retryAt - DAY_SECONDS + trialSeconds(30),
        onDiscountList: true,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
      nowSeconds: retryAt,
    })
    expect(plan).to.deep.equal({ cancel: false, renew: false, removeFromDiscountList: true })
  })

  it('still shortens a listed free extension on a later retry', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: freeYear + MINT_TERM_SECONDS,
        onDiscountList: true,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
      nowSeconds: MINTED_AT + 3 * DAY_SECONDS,
    })
    expect(plan).to.deep.equal({ cancel: true, renew: true, removeFromDiscountList: true })
  })

  it('leaves a paid extension alone once the wallet is off the list', () => {
    const plan = planTrialSettlement({
      state: {
        expiresAt: freeYear + MINT_TERM_SECONDS,
        onDiscountList: false,
        operatorApproved: true,
      },
      mintedAtSeconds: MINTED_AT,
      trialDays: 30,
    })
    expect(plan.cancel).to.equal(false)
    expect(plan.renew).to.equal(false)
    expect(plan.removeFromDiscountList).to.equal(false)
    expect(plan.skippedReason).to.equal('expiry_changed')
  })
})

describe('mintedTokenIdFromReceipt', () => {
  it('reads the token id from the mint Transfer log', () => {
    const receipt = {
      logs: [
        {
          address: CITIZEN,
          topics: [TRANSFER, topic(BigInt(0)), topic(RECIPIENT), topic(BigInt(842))],
        },
      ],
    }
    expect(mintedTokenIdFromReceipt(receipt, CITIZEN, RECIPIENT)).to.equal(BigInt(842))
  })

  it('ignores transfers from other contracts or to other wallets', () => {
    const receipt = {
      logs: [
        {
          address: '0x0000000000000000000000000000000000000bad',
          topics: [TRANSFER, topic(BigInt(0)), topic(RECIPIENT), topic(BigInt(1))],
        },
        {
          address: CITIZEN,
          topics: [
            TRANSFER,
            topic(BigInt(0)),
            topic('0x00000000000000000000000000000000000000bb'),
            topic(BigInt(2)),
          ],
        },
      ],
    }
    expect(mintedTokenIdFromReceipt(receipt, CITIZEN, RECIPIENT)).to.equal(null)
  })
})

describe('trial mint recovery', () => {
  const freeMint = fs.readFileSync(path.join(__dirname, '../pages/api/mission/freeMint.ts'), 'utf8')
  const settlement = fs.readFileSync(
    path.join(__dirname, '../lib/citizen/trialSettlement.ts'),
    'utf8'
  )

  it('gives the mint route enough time to finish the trial follow-up calls', () => {
    expect(freeMint).to.include('export const config')
    expect(freeMint).to.include('maxDuration: 300')
  })

  it('settles a trial when the mint landed but the receipt wait threw', () => {
    expect(freeMint).to.include('settleTrialAfterUnconfirmedMint')
    expect(freeMint).to.include('trialDays && mintedAnyway && hsmAccount')
    expect(settlement).to.include('export async function settleTrialAfterUnconfirmedMint')
    expect(settlement).to.include('await recordPendingTrial(pending)')
  })
})

describe('telling a free month from a paid year', () => {
  const start = 1_800_000_000
  const end = start + trialSeconds(30)

  it('matches the free month, including one set up a little late', () => {
    expect(isFreeMonthTerm(end, end)).to.equal(true)
    expect(isFreeMonthTerm(end + DAY_SECONDS, end)).to.equal(true)
  })

  it('counts a member who paid for a year, or was never on one, as paid', () => {
    expect(isFreeMonthTerm(end + 365 * DAY_SECONDS, end)).to.equal(false)
    expect(isFreeMonthTerm(end, undefined)).to.equal(false)
    expect(isFreeMonthTerm(end, NaN)).to.equal(false)
  })
})

describe('homepage free month', () => {
  const offer = {
    ctaHref: '/citizen',
    ctaLabel: 'Become a Citizen',
    isCitizen: false,
  } as Parameters<typeof withFreeMonth>[0]

  it('opens the free month only when a real wallet is configured', () => {
    expect(freeMonthHref(CITIZEN)?.toLowerCase()).to.equal(
      `/citizen?invite=ref-${CITIZEN.toLowerCase()}`
    )
    expect(freeMonthHref(` ${CITIZEN} `)).to.equal(freeMonthHref(CITIZEN))
    expect(freeMonthHref('')).to.equal(null)
    expect(freeMonthHref('not-a-wallet')).to.equal(null)
  })

  it('never promises a free month without an invite when none is configured', () => {
    const result = withFreeMonth(offer, null)
    expect(result.ctaHref).to.equal('/citizen')
    expect(result.ctaLabel).to.equal('Become a Citizen')
    expect(result.freeMonthNote).to.contain('invite')
    expect(result.freeMonthOpen).to.equal(false)
  })

  it('sends visitors to the invite when one is configured', () => {
    const href = freeMonthHref(CITIZEN)
    const result = withFreeMonth(offer, href)
    expect(result.ctaHref).to.equal(href)
    expect(result.freeMonthOpen).to.equal(true)
  })

  it('leaves the offer alone for someone who is already a Citizen', () => {
    const citizen = { ...offer, isCitizen: true }
    expect(withFreeMonth(citizen, freeMonthHref(CITIZEN))).to.deep.equal({
      ...citizen,
      freeMonthNote: null,
      freeMonthOpen: false,
    })
  })
})
