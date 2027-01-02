/// <reference types="node" />
/// <reference types="mocha" />
// Which checkout the site sells through, and at what price, for every state the
// contracts can be in. The chain is a fake; the amounts are the ones they use.
import { expect } from 'chai'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_CHECKOUT_ADDRESSES,
  CITIZEN_CHECKOUT_V2_ADDRESSES,
  CITIZEN_CHECKOUT_V3_ADDRESSES,
  DEFAULT_CHAIN_V5,
  FEE_HOOK_ADDRESSES,
  MOONEY_ADDRESSES,
  TEAM_ADDRESSES,
  UNISWAP_V3_QUOTER_V2_ADDRESSES,
  UNISWAP_V4_QUOTER_ADDRESSES,
  ZERO_ADDRESS,
} from 'const/config'
import { citizenVotingTerms, mooneySharePhrase } from 'const/joinPageContent'
import { arbitrum } from '../lib/rpc/chains'
import { getChainSlug } from '../lib/thirdweb/chain'

const Module = require('module')

const YEAR = 365 * 24 * 60 * 60
const milli = (n: number) => BigInt(Math.round(n * 1e6)) * BigInt(1e12)
const PRICE_PER_SECOND = BigInt(856165313) // 0.027 ETH a year
const WALLET = '0x00000000000000000000000000000000000000aa'
const REFERRER = '0x00000000000000000000000000000000000000bb'
const NFT = CITIZEN_ADDRESSES.arbitrum
const V1 = CITIZEN_CHECKOUT_ADDRESSES.arbitrum
const V2 = CITIZEN_CHECKOUT_V2_ADDRESSES.arbitrum
const V3 = CITIZEN_CHECKOUT_V3_ADDRESSES.arbitrum

type Answers = Record<string, unknown>
let chain: Record<string, Answers>

const V3_AMOUNTS = {
  yearPriceWei: milli(0.06134),
  mooneyWei: milli(0.01549),
  referralWei: milli(0.01549),
  firstNewTokenId: BigInt(272),
  hasPaid: false,
  // One more year for somebody who was a Citizen before the price went up.
  quote: ([, seconds]: [string, number]) => {
    const later = BigInt(seconds / YEAR - 1)
    const stake = milli(0.009) + milli(0.01549) * later
    const treasury = milli(0.027) + milli(0.04585) * later
    return [treasury, stake, treasury + stake]
  },
}

const today = () => ({
  [NFT]: { pricePerSecond: PRICE_PER_SECOND },
  [V1]: { paused: false },
  [V2]: { paused: false, referralBps: BigInt(100) },
})
const afterTheBatch = () => ({
  ...today(),
  [V1]: { paused: true },
  [V2]: { paused: true, referralBps: BigInt(100) },
  [V3]: { paused: false, ...V3_AMOUNTS },
})

/** A fresh copy, since the module remembers its last answer. */
function load(): typeof import('../lib/subscription/citizenCheckout') {
  const real = Module._load
  Module._load = function (request: string, ...rest: any[]) {
    if (request.endsWith('thirdweb/client')) return { __esModule: true, default: {} }
    if (request !== 'thirdweb') return real.call(this, request, ...rest)
    return {
      ...real.call(this, request, ...rest),
      getContract: (options: any) => options,
      readContract: async ({ contract, method, params }: any) => {
        const answer = chain[contract.address]?.[method]
        if (answer === undefined) throw new Error(`No ${method} at ${contract.address}`)
        return typeof answer === 'function' ? answer(params) : answer
      },
    }
  }
  const file = require.resolve('../lib/subscription/citizenCheckout')
  delete require.cache[file]
  try {
    return require(file)
  } finally {
    Module._load = real
    // No other spec in this run may get the fake chain.
    delete require.cache[file]
  }
}

const resolve = () => load().resolveCitizenCheckout(arbitrum)
const failure = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (err) => err as Error
  )

describe('which citizen checkout is open', () => {
  beforeEach(() => {
    chain = today()
  })

  it('sells through V2 at 0.036 ETH until the new one opens', async () => {
    const checkout = (await resolve())!
    expect(checkout.version).to.equal(2)
    expect(checkout.contract.address).to.equal(V2)
    expect(Number(checkout.yearWei) / 1e18).to.be.closeTo(0.036, 1e-6)
    expect(Number(checkout.mooneyWei) / Number(checkout.yearWei)).to.be.closeTo(0.25, 1e-6)
    expect(Number(checkout.referralWei) / 1e18).to.be.closeTo(0.0036, 1e-6)
  })

  it('moves to V3 and its own price as soon as it opens', async () => {
    chain = afterTheBatch()
    const checkout = (await resolve())!
    expect(checkout.version).to.equal(3)
    expect(checkout.contract.address).to.equal(V3)
    expect(checkout.yearWei).to.equal(V3_AMOUNTS.yearPriceWei)
    expect(checkout.mooneyWei).to.equal(V3_AMOUNTS.mooneyWei)
    expect(checkout.referralWei).to.equal(V3_AMOUNTS.referralWei)
  })

  it('ignores V3 when somebody only deployed it', async () => {
    chain[V3] = { ...V3_AMOUNTS, paused: false, yearPriceWei: BigInt(0), mooneyWei: BigInt(0) }
    expect((await resolve())!.version).to.equal(2)
  })

  it('goes back to V2 when V3 is paused and V2 is not, whatever price V3 still has', async () => {
    chain = { ...today(), [V3]: { ...V3_AMOUNTS, paused: true } }
    expect((await resolve())!.version).to.equal(2)
  })

  it('falls back to V1, which pays no referrals', async () => {
    chain[V2].paused = true
    const checkout = (await resolve())!
    expect(checkout.version).to.equal(1)
    expect(checkout.referralWei).to.equal(BigInt(0))
  })

  it('names no price while every sale is closed', async () => {
    chain = { ...afterTheBatch(), [V3]: { ...V3_AMOUNTS, paused: true } }
    expect((await failure(resolve()))?.message).to.match(/No citizen checkout is open/)
  })

  it('does not fall back to an old price when V3 cannot be read', async () => {
    chain = afterTheBatch()
    delete chain[V3]
    expect(await failure(resolve())).to.be.an('error')
  })

  it('has no checkout on a chain without one', async () => {
    expect(await load().resolveCitizenCheckout({ id: 11155111 })).to.equal(null)
  })

  it('asks the chain again after a while, so an open page follows a change', async () => {
    const realSetTimeout = global.setTimeout
    let expire = () => {}
    global.setTimeout = ((fn: () => void, ms: number) => {
      expect(ms).to.be.at.most(10_000)
      expire = fn
    }) as any
    try {
      const { resolveCitizenCheckout } = load()
      expect((await resolveCitizenCheckout(arbitrum))!.version).to.equal(2)
      chain = afterTheBatch()
      expect((await resolveCitizenCheckout(arbitrum))!.version).to.equal(2)
      expire()
      expect((await resolveCitizenCheckout(arbitrum))!.version).to.equal(3)
    } finally {
      global.setTimeout = realSetTimeout
    }
  })
})

describe('what a citizen pays', () => {
  const treasuryWei = PRICE_PER_SECOND * BigInt(YEAR)
  const pay = (input: { treasuryWei: bigint; years?: number }) =>
    load().citizenPayment(arbitrum, { wallet: WALLET, ...input })

  beforeEach(() => {
    chain = today()
  })

  it('is four thirds of the NFT price before V3, with a quarter for MOONEY', async () => {
    const payment = await pay({ treasuryWei })
    expect(payment.total).to.equal((treasuryWei * BigInt(4)) / BigInt(3))
    expect(payment.mooney).to.equal(payment.total - treasuryWei)
    expect(payment.laterYear).to.equal(undefined)
  })

  it('is the quote for that wallet on V3, and says what later years cost', async () => {
    chain = afterTheBatch()
    const one = await pay({ treasuryWei })
    expect(one).to.deep.equal({
      total: milli(0.036),
      mooney: milli(0.009),
      laterYear: milli(0.06134),
    })
    const two = await pay({ treasuryWei: treasuryWei * BigInt(2), years: 2 })
    expect(two.total).to.equal(milli(0.09734))
    expect(two.laterYear).to.equal(milli(0.06134))
  })

  it('mentions no other price to somebody who pays the full one', async () => {
    chain = afterTheBatch()
    chain[V3].quote = () => [milli(0.04585), milli(0.01549), milli(0.06134)]
    expect(await pay({ treasuryWei })).to.deep.equal({
      total: milli(0.06134),
      mooney: milli(0.01549),
    })
  })

  it('is nothing for a free invite, in both states', async () => {
    for (const state of [today(), afterTheBatch()]) {
      chain = state
      expect(await pay({ treasuryWei: BigInt(0) })).to.deep.equal({
        total: BigInt(0),
        mooney: BigInt(0),
      })
    }
  })
})

describe('the public yearly prices', () => {
  const slug = getChainSlug(DEFAULT_CHAIN_V5)
  const checkouts = [
    CITIZEN_CHECKOUT_ADDRESSES,
    CITIZEN_CHECKOUT_V2_ADDRESSES,
    CITIZEN_CHECKOUT_V3_ADDRESSES,
  ]
  const configured = checkouts.map((addresses) => addresses[slug])
  before(() => [V1, V2, V3].forEach((address, i) => (checkouts[i][slug] = address)))
  after(() =>
    checkouts.forEach((addresses, i) => {
      if (configured[i]) addresses[slug] = configured[i]
      else delete addresses[slug]
    })
  )

  it('show what the open checkout charges a new citizen', async () => {
    const price = async () => (await load().readPublicYearPrice('citizen')).eth
    chain = { ...today(), [CITIZEN_ADDRESSES[slug]]: { pricePerSecond: PRICE_PER_SECOND } }
    expect(await price()).to.be.closeTo(0.036, 1e-6)
    chain = afterTheBatch()
    expect(await price()).to.equal(0.06134)
  })

  it('show everybody the full team price, and the nonprofit refund once the new price is live', async () => {
    const team = async (pricePerSecond: bigint) => {
      chain = { [TEAM_ADDRESSES[slug]]: { pricePerSecond } }
      return load().readPublicYearPrice('team')
    }
    const now = await team(BigInt(11415525114))
    expect(now.eth).to.be.closeTo(0.36, 1e-6)
    expect(now.nonprofitUsd).to.equal(null)
    const next = await team(BigInt(9804033486))
    expect(next.eth).to.be.closeTo(0.30918, 1e-5)
    expect(next.nonprofitUsd).to.equal(199)
  })
})

describe('the least MOONEY a checkout may accept', () => {
  const stake = milli(0.01549)

  it('comes from the pool that checkout buys from', async () => {
    const asked: Record<string, any> = {}
    chain = {
      [UNISWAP_V3_QUOTER_V2_ADDRESSES.arbitrum]: {
        quoteExactInputSingle: ([params]: any[]) => {
          asked.v3 = params
          return [BigInt(1000), BigInt(0), 0, BigInt(0)]
        },
      },
      [UNISWAP_V4_QUOTER_ADDRESSES.arbitrum]: {
        quoteExactInputSingle: ([params]: any[]) => {
          asked.v4 = params
          return [BigInt(2000), BigInt(0)]
        },
      },
    }
    const { quoteMinMooneyOut } = load()
    for (const version of [1, 2] as const) {
      expect(await quoteMinMooneyOut(arbitrum, { version }, stake)).to.equal(BigInt(950))
    }
    expect(asked.v4).to.equal(undefined)
    expect(await quoteMinMooneyOut(arbitrum, { version: 3 }, stake)).to.equal(BigInt(1900))
    expect(asked.v3.amountIn).to.equal(stake)
    expect(asked.v4).to.deep.equal({
      // The same key as MOONEY_POOL_FEE and its neighbours in CitizenCheckoutV3.
      poolKey: {
        currency0: ZERO_ADDRESS,
        currency1: MOONEY_ADDRESSES.arbitrum,
        fee: 10_000,
        tickSpacing: 200,
        hooks: FEE_HOOK_ADDRESSES.arbitrum,
      },
      zeroForOne: true,
      exactAmount: stake,
      hookData: '0x',
    })
  })
})

describe('the calls each checkout takes', () => {
  const { citizenCheckoutMintCall, citizenCheckoutRenewParams, renewalPaysReferrer } = load()

  it('passes a referrer to the mint of V2 and V3, never of V1', () => {
    const sent = ([1, 2, 3] as const).map(
      (version) =>
        citizenCheckoutMintCall({ version }, [] as any, BigInt(1), REFERRER).params.length
    )
    expect(sent).to.deep.equal([2, 3, 3])
    expect(
      citizenCheckoutMintCall({ version: 3 }, [] as any, BigInt(1)).method.inputs
    ).to.have.length(2)
  })

  it('renews V3 with a referrer slot and the others without one', () => {
    expect(
      citizenCheckoutRenewParams({ version: 2 }, '4', YEAR, BigInt(1), REFERRER)
    ).to.deep.equal(['4', YEAR, BigInt(1)])
    expect(citizenCheckoutRenewParams({ version: 3 }, '4', YEAR, BigInt(1))[3]).to.equal(
      ZERO_ADDRESS
    )
    expect(citizenCheckoutRenewParams({ version: 3 }, '4', YEAR, BigInt(1), REFERRER)[3]).to.equal(
      REFERRER
    )
  })

  it('looks for a referrer only on the first payment of somebody who joined since', async () => {
    chain = afterTheBatch()
    const contract = { address: V3 } as any
    expect(await renewalPaysReferrer({ version: 3, contract }, '272')).to.equal(true)
    expect(await renewalPaysReferrer({ version: 3, contract }, '271')).to.equal(false)
    chain[V3].hasPaid = true
    expect(await renewalPaysReferrer({ version: 3, contract }, '272')).to.equal(false)
    expect(await renewalPaysReferrer({ version: 2, contract }, '272')).to.equal(false)
  })
})

describe('the words for the MOONEY share', () => {
  it('only claims an exact quarter when it is one', () => {
    expect(mooneySharePhrase(0.25)).to.equal('One quarter')
    expect(mooneySharePhrase(0.01549 / 0.06134)).to.equal('About a quarter')
    expect(mooneySharePhrase(0.4)).to.equal('About 40%')
    expect(citizenVotingTerms(0.01549 / 0.06134)).to.include(
      'About a quarter of paid Citizen dues buys MOONEY.'
    )
    expect(citizenVotingTerms(null)).to.not.include('buys MOONEY')
  })
})
