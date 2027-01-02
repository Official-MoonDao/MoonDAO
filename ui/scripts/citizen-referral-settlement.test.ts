// Runs the real settlement code against a fake Redis, chain and server wallet.
import { expect } from 'chai'
import { CITIZEN_CHECKOUT_V3_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import { utils } from 'ethers'
import { getChainSlug } from '../lib/thirdweb/chain'

const Module = require('module')
const DAY = 86400,
  now = () => Math.floor(Date.now() / 1000)
let db: any,
  chainState: any,
  sent: any[],
  mails: any[],
  balance: string,
  sendFails: boolean,
  dayCount: number
class FakeRedis {
  async get(k: string) {
    return db[k] ?? null
  }
  async set(k: string, v: any, o: any) {
    if (o?.nx && k in db) return null
    db[k] = JSON.parse(JSON.stringify(v))
    return 'OK'
  }
  async del(k: string) {
    delete db[k]
  }
  async exists(k: string) {
    return k in db ? 1 : 0
  }
  async incr() {
    return ++dayCount
  }
  async expire() {}
  async sadd(k: string, m: string) {
    ;(db[k] ??= []).push(m)
  }
  async srem(k: string, m: string) {
    db[k] = (db[k] ?? []).filter((x: string) => x !== m)
  }
  async smembers(k: string) {
    return db[k] ?? []
  }
  async zadd() {}
}
const payment = new utils.Interface([
  'function expiresAt(uint256) view returns (uint256)',
  'function hasPaid(uint256) view returns (bool)',
  'function referrerOf(uint256) view returns (address)',
  'function referralWei() view returns (uint256)',
])
// The real multicall answers with no data for an address that has no code.
const answerCalls = (calls: { callData: string }[]) =>
  calls.map(({ callData }) => {
    const { name } = payment.getFunction(callData.slice(0, 10) as any)
    const value = chainState[name]
    return {
      success: true,
      returnData: value === undefined ? '0x' : payment.encodeFunctionResult(name as any, [value]),
    }
  })
const real = Module._load
Module._load = function (r: string, ...a: any[]) {
  if (r === '@upstash/redis') return { Redis: FakeRedis }
  if (r.endsWith('hsm-signer'))
    return {
      isHSMAvailable: () => true,
      getHSMAddress: async () => '0x1',
      sendEthFromHSM: async (to: string, v: bigint) => {
        sent.push([to, v])
        if (sendFails) throw new Error('timeout')
        return '0xpay'
      },
    }
  if (r.endsWith('nodemailer/nodemailer'))
    return {
      opEmail: 'op@x.co',
      createMoonDaoGmailTransport: () => ({ sendMail: async (m: any) => mails.push(m) }),
    }
  if (r.endsWith('thirdweb/serverClient')) return { serverClient: {} }
  if (r.endsWith('thirdweb/client')) return { __esModule: true, default: {} }
  if (r === 'thirdweb/adapters/ethers5')
    return {
      ethers5Adapter: { provider: { toEthers: () => ({ getBalance: async () => balance }) } },
    }
  if (r === 'thirdweb')
    return {
      ...real.call(this, r, ...a),
      getContract: (x: any) => x,
      readContract: async ({ method, params }: any) =>
        method.includes('aggregate3') ? answerCalls(params[0]) : chainState[method],
    }
  return real.call(this, r, ...a)
}
const S = require('../lib/citizen/referralSettlement')
const st = require('../lib/citizen/referralStore')
const T = require('../lib/citizen/referralTrial')
// Only the modules above should see the fakes, not other specs in this run.
Module._load = real
delete require.cache[require.resolve('../lib/subscription/citizenCheckout')]

const A = '0x00000000000000000000000000000000000000aa',
  R = '0x00000000000000000000000000000000000000bb'
describe('referral settlement', () => {
  const env = process.env as Record<string, string | undefined>
  const saved = { url: process.env.UPSTASH_REDIS_URL, token: process.env.UPSTASH_REDIS_TOKEN }
  before(() => {
    process.env.UPSTASH_REDIS_URL = 'fake'
    process.env.UPSTASH_REDIS_TOKEN = 'fake'
  })
  after(() => {
    if (saved.url === undefined) delete env.UPSTASH_REDIS_URL
    else process.env.UPSTASH_REDIS_URL = saved.url
    if (saved.token === undefined) delete env.UPSTASH_REDIS_TOKEN
    else process.env.UPSTASH_REDIS_TOKEN = saved.token
  })
  beforeEach(async () => {
    db = {}
    sent = []
    mails = []
    balance = '250000000000000000'
    sendFails = false
    dayCount = 0
    const t = now() - 5 * DAY
    chainState = {
      expiresAt: BigInt(t + 30 * DAY),
      isWhitelisted: false,
      getRenewalPrice: BigInt('27000000000000000'),
    }
    await st.recordReferral(
      T.buildReferralRecord({ address: A, tokenId: '9', referrer: R, userId: 'u', mintedAt: t })
    )
  })
  const pay = async () => {
    await S.settleReferral(A) // sees the trial as set up
    chainState.expiresAt += BigInt(365 * DAY)
  }
  it('does nothing on an unpaid trial', async () => {
    expect((await S.settleReferral(A)).status).to.equal('open')
    expect(sent).to.have.length(0)
  })
  it('pays once, even called at the same time', async () => {
    await pay()
    await Promise.all([S.settleReferral(A), S.settleReferral(A), S.settleReferral(A)])
    await S.settleReferral(A)
    expect(sent).to.deep.equal([[R, BigInt('13500000000000000')]])
    expect((await st.readReferral(A)).status).to.equal('paid')
    expect(await st.listOpenReferrals()).to.deep.equal([])
  })
  it('keeps the debt when out of funds, pays after a top-up', async () => {
    await pay()
    balance = '1000'
    const r = await S.settleOpenReferrals(Date.now() + 9999)
    expect(r.problems[0].problem).to.equal('payout_wallet_needs_funds')
    expect(sent).to.have.length(0)
    balance = '250000000000000000'
    expect((await S.settleOpenReferrals(Date.now() + 9999)).paid).to.equal(1)
  })
  it('stops at the daily limit without losing the reward', async () => {
    await pay()
    dayCount = 20
    expect((await S.settleReferral(A)).blocked).to.equal('daily_payout_limit')
    expect((await st.readReferral(A)).status).to.equal('due')
  })
  it('never retries a failed send, and emails MoonDAO', async () => {
    await pay()
    sendFails = true
    await S.settleReferral(A)
    sendFails = false
    await S.settleReferral(A)
    expect(sent).to.have.length(1)
    expect(mails).to.have.length(1)
  })
  it('does not pay for time that was added for free during setup', async () => {
    // On the list at first, and already long by the time it comes off.
    chainState.isWhitelisted = true
    chainState.expiresAt += BigInt(365 * DAY)
    expect((await S.settleReferral(A)).status).to.equal('open')
    chainState.isWhitelisted = false
    expect((await S.settleReferral(A)).status).to.equal('review')
    expect(sent).to.have.length(0)
    expect(mails).to.have.length(1)
  })
  it('does not pay for a kept free year plus a few paid days', async () => {
    chainState.expiresAt += BigInt((335 + 15) * DAY)
    expect((await S.settleReferral(A)).status).to.equal('review')
    expect(sent).to.have.length(0)
  })
  describe('once CitizenCheckoutV3 takes the payments', () => {
    const slug = getChainSlug(DEFAULT_CHAIN_V5)
    const configured = CITIZEN_CHECKOUT_V3_ADDRESSES[slug]
    const REWARD = BigInt('15490000000000000')
    const NOBODY = '0x' + '0'.repeat(40)
    before(() => {
      CITIZEN_CHECKOUT_V3_ADDRESSES[slug] = '0xbcC06c84b17985593a42E256F922012782975d4A'
    })
    after(() => {
      if (configured) CITIZEN_CHECKOUT_V3_ADDRESSES[slug] = configured
      else delete CITIZEN_CHECKOUT_V3_ADDRESSES[slug]
    })
    const open = (paid: object) =>
      Object.assign(chainState, {
        hasPaid: false,
        referrerOf: NOBODY,
        referralWei: REWARD,
        ...paid,
      })

    it('keeps today’s reward while it is not deployed', async () => {
      await pay()
      await S.settleReferral(A)
      expect(sent).to.deep.equal([[R, BigInt('13500000000000000')]])
    })
    it('sends nothing when the checkout already paid, and tells the referrer once', async () => {
      await st.rememberReferrerEmail([R], 'r@x.co')
      await pay()
      open({ hasPaid: true, referrerOf: R })
      await Promise.all([S.settleReferral(A), S.settleReferral(A)])
      expect(sent).to.have.length(0)
      const record = await st.readReferral(A)
      expect(record).to.include({ status: 'paid', rewardWei: REWARD.toString() })
      expect(mails).to.have.length(1)
      expect(mails[0].text).to.not.match(/arbiscan|undefined/)
    })
    it('sends the new reward when the payment named nobody', async () => {
      await pay()
      open({ hasPaid: true })
      expect((await S.settleReferral(A)).status).to.equal('paid')
      expect(sent).to.deep.equal([[R, REWARD]])
    })
    it('keeps half the old price for a year that was not bought through it', async () => {
      await pay()
      open({})
      await S.settleReferral(A)
      expect(sent).to.deep.equal([[R, BigInt('13500000000000000')]])
    })
    it('never sends more than the checkout pays when the NFT contract has its full price', async () => {
      await pay()
      chainState.getRenewalPrice = BigInt('62880000000000000')
      open({})
      await S.settleReferral(A)
      expect(sent).to.deep.equal([[R, REWARD]])
    })
    it('closes the referral when the reward went to somebody else', async () => {
      await pay()
      open({ hasPaid: true, referrerOf: '0x' + 'c'.repeat(40) })
      expect((await S.settleReferral(A)).status).to.equal('closed')
      expect(sent).to.have.length(0)
    })
    it('looks again before sending a reward that had to wait', async () => {
      await pay()
      open({})
      balance = '1000'
      expect((await S.settleReferral(A)).blocked).to.equal('payout_wallet_needs_funds')
      balance = '250000000000000000'
      open({ hasPaid: true, referrerOf: R })
      expect((await S.settleReferral(A)).status).to.equal('paid')
      expect(sent).to.have.length(0)
    })
  })
  it('reports a held reward to the hourly job once', async () => {
    chainState.expiresAt += BigInt(365 * DAY)
    expect((await S.settleReferral(A)).status).to.equal('review')
    const first = await S.settleOpenReferrals(Date.now() + 5000)
    expect(first.problems.map((p: any) => p.address)).to.deep.equal([A])
    expect((await S.settleOpenReferrals(Date.now() + 5000)).problems).to.have.length(0)
  })
  it('credits a minted trial once, and never replaces the first credit', async () => {
    const B = '0x00000000000000000000000000000000000000cc'
    const minted = { address: B, tokenId: '10', mintedAt: now() }
    await S.creditReferral(minted, { referrer: R, userId: 'u2' })
    await S.creditReferral(minted, { referrer: A, userId: 'u3' })
    expect((await st.readReferral(B)).referrer).to.equal(R)
    expect(await st.listOpenReferrals()).to.include(B)
    expect(await st.hasClaimedReferralTrial('u2')).to.equal(true)
  })
  it('credits the referrer when the mint landed but its confirmation failed', () => {
    const route = require('fs').readFileSync('pages/api/mission/freeMint.ts', 'utf8')
    const recovery = route.slice(route.indexOf('const recovered = await'))
    expect(recovery.slice(0, 400)).to.include('creditReferral(minted, credit)')
  })
  it('one trial per account', async () => {
    expect(await st.claimReferralTrial('p', A)).to.equal(true)
    expect(await st.claimReferralTrial('p', R)).to.equal(false)
    expect(await st.hasClaimedReferralTrial('p')).to.equal(true)
  })
})
