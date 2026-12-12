import { expect } from 'chai'
import {
  CITIZEN_ADDRESSES,
  JBV5_TERMINAL_ADDRESS,
  MOONDAO_ARBITRUM_TREASURY,
  TEAM_ADDRESSES,
} from 'const/config'
import {
  getCanonicalSubscriptionRevenue,
  getTreasuryReceipts,
  TreasuryReceiptsUnavailable,
} from './canonicalRevenue'
import { getProgramRevenue } from './programRevenue'
import { InternalTx, treasuryReceipts } from './treasuryReceipts'

const safe = MOONDAO_ARBITRUM_TREASURY
const team = TEAM_ADDRESSES.arbitrum
const citizen = CITIZEN_ADDRESSES.arbitrum
const timestamp = Date.UTC(2026, 7, 26)
const half = '500000000000000000'

// Reproduce the two ETH legs of the Aug 26 Team renewal. The trace paths,
// block and timestamp are illustrative; the hash is the audited transaction.
const payment: InternalTx = {
  hash: '0x32199aebc8888f0fcabb788fcc73685062342e6c8347e4eecc94cc82b0ecf941',
  blockNumber: '490000000',
  timeStamp: String(timestamp / 1000),
  from: safe,
  to: team,
  value: half,
  traceId: '0_1',
  isError: '0',
}
const refund = { ...payment, traceId: '0_1_0', from: team, to: safe }
const otherHash = `0x${'b'.repeat(64)}`

describe('treasury receipt accounting', () => {
  it('excludes the 0.5 ETH self-funded renewal by flow, not hash or trace order', () => {
    expect(treasuryReceipts([refund, payment], safe)).to.deep.equal([])
    expect(treasuryReceipts([refund], safe)[0].valueETH).to.equal(0.5)
    expect(
      treasuryReceipts(
        [
          { ...payment, hash: otherHash.toUpperCase(), to: team.toLowerCase() },
          { ...refund, hash: otherHash, to: safe.toLowerCase() },
        ],
        safe
      )
    ).to.deep.equal([])
  })

  it('keeps mixed batches, distinct equal renewals, and separate transactions', () => {
    const sibling = { ...refund, traceId: '0_10_0' }
    const receipts = treasuryReceipts(
      [
        sibling,
        { ...sibling, traceId: '0_11_0' },
        { ...refund, traceId: '0_2', from: citizen },
        { ...refund, hash: otherHash },
        { ...payment, value: '1000000000000000000' },
        refund,
        { ...refund },
        { ...sibling },
      ],
      safe
    )
    expect(receipts.map((r) => r.from)).to.deep.equal([team, team, citizen, team])
    expect(receipts.map((r) => r.valueETH)).to.deep.equal([0.5, 0.5, 0.5, 0.5])
  })

  it('does not debit a sibling deposit when a different payment had no return', () => {
    const sibling = { ...refund, traceId: '0_10_0' }
    const receipts = treasuryReceipts([payment, sibling], safe)
    expect(receipts.map((r) => r.valueETH)).to.deep.equal([0.5])
  })

  it('deduplicates both sides before subtracting a partial return in wei', () => {
    const deposit = { ...refund, value: '500000000000000001' }
    const receipts = treasuryReceipts([deposit, payment, { ...payment }, { ...deposit }], safe)
    expect(receipts.map((r) => r.valueETH)).to.deep.equal([1e-18])
  })

  it('nets flat calls once per counterparty in wei, even without trace IDs', () => {
    const receipts = treasuryReceipts(
      [
        { ...payment, traceId: undefined },
        { ...refund, traceId: undefined, value: '499999999999999999' },
        { ...refund, traceId: undefined, value: '2' },
        { ...refund, from: citizen, traceId: undefined },
      ],
      safe
    )
    expect(receipts.map((r) => r.valueETH)).to.deep.equal([1e-18, 0.5])
  })

  it('ignores failed, zero, and unrelated transfers in either direction', () => {
    const receipts = treasuryReceipts(
      [
        { ...payment, isError: '1' },
        refund,
        { ...refund, traceId: '1', isError: '1' },
        { ...refund, traceId: '2', value: '0' },
        { ...refund, traceId: '3', to: citizen },
        { ...payment, traceId: '4', to: citizen },
      ],
      safe
    )
    expect(receipts.map((r) => r.valueETH)).to.deep.equal([0.5])
  })

  it('rejects conflicting copies of one trace', () => {
    expect(() => treasuryReceipts([refund, { ...refund, value: '1' }], safe)).to.throw(
      'Conflicting treasury traces'
    )
  })
})

describe('treasury receipt ingestion', () => {
  const originalFetch = globalThis.fetch
  const originalNow = Date.now
  const key = 'NEXT_PUBLIC_ETHERSCAN_API_KEY'
  const originalKey = process.env[key]
  let clock = Date.UTC(2020, 0, 1)
  let requests: URL[]
  let replies: unknown[]

  beforeEach(() => {
    requests = []
    replies = []
    // Advance past the memo TTL between tests; leave it expired on teardown.
    clock += 3600000
    Date.now = () => clock
    process.env[key] = 'fixture'
    globalThis.fetch = async (input) => {
      requests.push(new URL(String(input)))
      return new Response(JSON.stringify(replies.shift() ?? { status: '0', message: 'NOTOK' }))
    }
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    Date.now = originalNow
    if (originalKey === undefined) Reflect.deleteProperty(process.env, key)
    else process.env[key] = originalKey
  })

  const ok = (result: InternalTx[]) => ({ status: '1', message: 'OK', result })

  it('shares a complete snapshot across windows, subscriptions and program fees', async () => {
    const earlier = { ...refund, blockNumber: '489999999', hash: otherHash, value: '0' }
    const fee = { ...refund, from: JBV5_TERMINAL_ADDRESS, traceId: '0_3_0' }
    replies.push(
      ok([...Array(999).fill(earlier), payment]),
      ok([
        payment,
        refund,
        { ...payment, to: JBV5_TERMINAL_ADDRESS, traceId: '0_3' },
        fee,
        { ...fee, traceId: '0_4' },
        { ...refund, traceId: '0_5' },
        { ...refund, from: citizen, traceId: '0_6' },
      ])
    )
    const [subs, programs, outside] = await Promise.all([
      getCanonicalSubscriptionRevenue(timestamp, timestamp, 2000),
      getProgramRevenue(timestamp, timestamp, 2000),
      getCanonicalSubscriptionRevenue(timestamp + 1, timestamp + 1000, 2000),
    ])
    expect(subs.team.txCount).to.equal(1)
    expect(subs.team.totalETH).to.equal(0.5)
    expect(subs.citizen.totalETH).to.equal(0.5)
    expect(subs.totalUSD).to.equal(2000)
    expect(programs.launchpad.txCount).to.equal(1)
    expect(programs.launchpad.totalUSD).to.equal(1000)
    expect(programs.unclassified.totalETH).to.equal(0)
    expect(outside.totalETH).to.equal(0)
    expect(await getTreasuryReceipts(timestamp, timestamp)).to.have.length(3)
    expect(requests.map((url) => url.searchParams.get('startblock'))).to.deep.equal([
      '0',
      payment.blockNumber,
    ])
    expect(Number(requests[0].searchParams.get('endblock'))).to.be.greaterThan(490000000)
  })

  it('rejects API errors, malformed traces, and incomplete pages without caching zeros', async () => {
    replies.push(
      { status: '0', message: 'NOTOK', result: [] },
      { status: '1', message: 'OK', result: null },
      ok([{ ...refund, value: '123abc' }]),
      ok(Array(1000).fill(payment)),
      ok([]),
      ok([refund])
    )
    for (let i = 0; i < 4; i++) {
      const result = await getTreasuryReceipts(timestamp, timestamp).catch((error) => error)
      expect(result).to.be.instanceOf(TreasuryReceiptsUnavailable)
    }
    expect(await getTreasuryReceipts(timestamp, timestamp)).to.have.length(1)
    expect(requests).to.have.length(6)
  })

  it('accepts a genuine no-transactions response', async () => {
    replies.push({ status: '0', message: 'No transactions found', result: [] })
    expect(await getTreasuryReceipts(timestamp, timestamp)).to.deep.equal([])
  })
})
