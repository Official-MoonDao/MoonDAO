import { CONTRIBUTIONS_ADDRESSES, HATS_ADDRESS, VOTES_TABLE_ADDRESSES } from 'const/config'
import { ensureSponsoredGas, refundSponsoredGas } from '@/lib/gas/client'
import {
  GAS_REFUND_MAX_AGE_SECONDS,
  decideRefund,
  gasBudgetWei,
  gasDailyCapWei,
  isSponsoredCall,
  sponsoredContracts,
  weiToGweiCeil,
} from '@/lib/gas/sponsorship'

const ARBITRUM = 42161
const WALLET = '0x1111111111111111111111111111111111111111'
const CONTRIBUTIONS = CONTRIBUTIONS_ADDRESSES.arbitrum
const BUDGET = gasBudgetWei(ARBITRUM)

function fakeFetch(replies: { status: number; body: any }[]) {
  const calls: { url: string; body: any; auth?: string }[] = []
  const fetcher = (async (url: string, init: any) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization })
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)]
    return { status: reply.status, ok: reply.status < 400, json: async () => reply.body }
  }) as unknown as typeof fetch
  return { calls, fetcher }
}

describe('sponsored gas: which calls qualify', () => {
  it('covers MoonDAO contracts on the chains the HSM sends on', () => {
    expect(isSponsoredCall({ chainId: ARBITRUM, to: CONTRIBUTIONS })).to.equal(true)
    expect(isSponsoredCall({ chainId: ARBITRUM, to: CONTRIBUTIONS.toLowerCase(), value: 0n })).to.equal(
      true
    )
    expect(isSponsoredCall({ chainId: 11155111, to: VOTES_TABLE_ADDRESSES.sepolia })).to.equal(true)
  })

  it('leaves out payments, other chains and shared third-party contracts', () => {
    expect(isSponsoredCall({ chainId: ARBITRUM, to: CONTRIBUTIONS, value: 1n })).to.equal(false)
    expect(isSponsoredCall({ chainId: ARBITRUM, to: CONTRIBUTIONS, value: '0x1' })).to.equal(false)
    expect(isSponsoredCall({ chainId: 1, to: CONTRIBUTIONS })).to.equal(false)
    expect(isSponsoredCall({ chainId: ARBITRUM, to: HATS_ADDRESS })).to.equal(false)
    expect(isSponsoredCall({ chainId: ARBITRUM, to: WALLET })).to.equal(false)
    expect(isSponsoredCall({ chainId: ARBITRUM, to: undefined })).to.equal(false)
  })

  it('skips config placeholders that are not addresses', () => {
    for (const address of sponsoredContracts(421614)) {
      expect(address).to.match(/^0x[0-9a-f]{40}$/)
    }
  })
})

describe('sponsored gas: refund decision', () => {
  const base = {
    chainId: ARBITRUM,
    wallet: WALLET,
    from: WALLET,
    to: CONTRIBUTIONS,
    value: 0n,
    succeeded: true,
    gasUsed: 400_000n,
    effectiveGasPrice: 20_000_000n,
    minedAtSeconds: 1_000_000,
    nowSeconds: 1_000_030,
  }

  it('refunds exactly the fee paid', () => {
    expect(decideRefund(base)).to.deep.equal({ refund: true, wei: 8_000_000_000_000n })
  })

  it('caps an overpriced call at one gas budget', () => {
    const decision = decideRefund({ ...base, effectiveGasPrice: 10n ** 12n })
    expect(decision).to.deep.equal({ refund: true, wei: BUDGET })
  })

  it("refuses someone else's transaction", () => {
    const decision = decideRefund({ ...base, from: '0x2222222222222222222222222222222222222222' })
    expect(decision).to.deep.equal({ refund: false, reason: 'wrong-sender' })
  })

  it('refuses other contracts, payments, reverts and old transactions', () => {
    expect(decideRefund({ ...base, to: HATS_ADDRESS })).to.deep.equal({
      refund: false,
      reason: 'not-sponsored',
    })
    expect(decideRefund({ ...base, to: null })).to.deep.equal({
      refund: false,
      reason: 'not-sponsored',
    })
    expect(decideRefund({ ...base, value: 5n })).to.deep.equal({
      refund: false,
      reason: 'not-sponsored',
    })
    expect(decideRefund({ ...base, succeeded: false })).to.deep.equal({
      refund: false,
      reason: 'failed',
    })
    expect(
      decideRefund({ ...base, nowSeconds: base.minedAtSeconds + GAS_REFUND_MAX_AGE_SECONDS + 1 })
    ).to.deep.equal({ refund: false, reason: 'too-old' })
  })
})

describe('sponsored gas: daily cap', () => {
  it('defaults to 200 budgets and takes a numeric override', () => {
    expect(gasDailyCapWei(ARBITRUM)).to.equal(BUDGET * 200n)
    expect(gasDailyCapWei(ARBITRUM, ' 123 ')).to.equal(123n)
    expect(gasDailyCapWei(ARBITRUM, 'lots')).to.equal(BUDGET * 200n)
  })

  it('counts spend in whole gwei, rounded up', () => {
    expect(weiToGweiCeil(0n)).to.equal(0)
    expect(weiToGweiCeil(1n)).to.equal(1)
    expect(weiToGweiCeil(10n ** 9n)).to.equal(1)
    expect(weiToGweiCeil(10n ** 9n + 1n)).to.equal(2)
    expect(Number.isSafeInteger(weiToGweiCeil(gasDailyCapWei(ARBITRUM)))).to.equal(true)
  })
})

describe('sponsored gas: client top-up', () => {
  const tx = { chainId: ARBITRUM, to: CONTRIBUTIONS, value: 0n }
  const getToken = async () => 'token'

  it('does nothing for a call that is not sponsored', async () => {
    const { calls, fetcher } = fakeFetch([{ status: 200, body: {} }])
    const result = await ensureSponsoredGas({
      wallet: WALLET,
      tx: { ...tx, to: HATS_ADDRESS },
      getBalance: async () => 0n,
      getToken,
      fetcher,
    })
    expect(result).to.equal('not-sponsored')
    expect(calls).to.have.length(0)
  })

  it('skips the request when the wallet already holds the budget', async () => {
    const { calls, fetcher } = fakeFetch([{ status: 200, body: {} }])
    const result = await ensureSponsoredGas({
      wallet: WALLET,
      tx,
      getBalance: async () => BUDGET,
      getToken,
      fetcher,
    })
    expect(result).to.equal('funded')
    expect(calls).to.have.length(0)
  })

  it('asks the server when the wallet is short, then waits for the balance', async () => {
    const { calls, fetcher } = fakeFetch([{ status: 200, body: { sponsored: true } }])
    let reads = 0
    const result = await ensureSponsoredGas({
      wallet: WALLET,
      tx,
      getBalance: async () => (reads++ < 2 ? 0n : BUDGET),
      getToken,
      fetcher,
      settleMs: 2_000,
    })
    expect(result).to.equal('topped-up')
    expect(calls).to.have.length(1)
    expect(calls[0].url).to.equal('/api/gas/sponsor')
    expect(calls[0].body).to.deep.equal({ wallet: WALLET, chainId: ARBITRUM, to: CONTRIBUTIONS })
    expect(calls[0].auth).to.equal('Bearer token')
    expect(reads).to.be.greaterThan(2)
  })

  it('asks the server when the balance cannot be read', async () => {
    const { calls, fetcher } = fakeFetch([{ status: 200, body: { sponsored: false, funded: true } }])
    const result = await ensureSponsoredGas({
      wallet: WALLET,
      tx,
      getBalance: async () => {
        throw new Error('rpc down')
      },
      getToken,
      fetcher,
    })
    expect(result).to.equal('funded')
    expect(calls).to.have.length(1)
  })

  it('never throws when the top-up is refused or the request fails', async () => {
    const refused = fakeFetch([{ status: 403, body: { sponsored: false } }])
    expect(
      await ensureSponsoredGas({
        wallet: WALLET,
        tx,
        getBalance: async () => 0n,
        getToken,
        fetcher: refused.fetcher,
      })
    ).to.equal('unavailable')

    const broken = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(
      await ensureSponsoredGas({
        wallet: WALLET,
        tx,
        getBalance: async () => 0n,
        getToken,
        fetcher: broken,
      })
    ).to.equal('unavailable')
  })
})

describe('sponsored gas: client refund', () => {
  const tx = { chainId: ARBITRUM, to: CONTRIBUTIONS, value: 0n }
  const txHash = `0x${'ab'.repeat(32)}`
  const getToken = async () => null

  it('does nothing for a call that is not sponsored', async () => {
    const { calls, fetcher } = fakeFetch([{ status: 200, body: { refunded: true } }])
    const result = await refundSponsoredGas({
      wallet: WALLET,
      tx: { ...tx, value: 1n },
      txHash,
      getToken,
      fetcher,
    })
    expect(result).to.equal('not-sponsored')
    expect(calls).to.have.length(0)
  })

  it('asks again while the transaction is not mined', async () => {
    const { calls, fetcher } = fakeFetch([
      { status: 202, body: { pending: true } },
      { status: 200, body: { refunded: true } },
    ])
    const result = await refundSponsoredGas({
      wallet: WALLET,
      tx,
      txHash,
      getToken,
      fetcher,
      retryDelayMs: 1,
    })
    expect(result).to.equal('refunded')
    expect(calls).to.have.length(2)
    expect(calls[0].url).to.equal('/api/gas/refund')
    expect(calls[0].body).to.deep.equal({ wallet: WALLET, chainId: ARBITRUM, txHash })
  })

  it('stops after a few tries and on a decline', async () => {
    const pending = fakeFetch([{ status: 202, body: { pending: true } }])
    expect(
      await refundSponsoredGas({
        wallet: WALLET,
        tx,
        txHash,
        getToken,
        fetcher: pending.fetcher,
        retryDelayMs: 1,
        maxAttempts: 3,
      })
    ).to.equal('pending')
    expect(pending.calls).to.have.length(3)

    const declined = fakeFetch([{ status: 200, body: { refunded: false, reason: 'too-old' } }])
    expect(
      await refundSponsoredGas({ wallet: WALLET, tx, txHash, getToken, fetcher: declined.fetcher })
    ).to.equal('declined')
    expect(declined.calls).to.have.length(1)
  })
})
