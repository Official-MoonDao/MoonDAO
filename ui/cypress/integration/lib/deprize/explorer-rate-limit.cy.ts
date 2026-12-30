import { expect } from 'chai'
import { fetchEtherscanBlockNumber, fetchEtherscanV2Logs } from '@/lib/deprize/etherscanLogs'

const LIMITED = {
  status: '0',
  message: 'NOTOK',
  result: 'Max calls per sec rate limit reached (3/sec)',
}
const LOGS = { status: '1', message: 'OK', result: [{ transactionHash: '0x1' }] }

const logArgs = {
  chainId: 42161,
  address: '0x0000000000000000000000000000000000000001',
  fromBlock: 1,
  toBlock: 2,
  topic0: '0x01',
  apiKey: 'test',
}

describe('explorer rate limit', () => {
  const realFetch = globalThis.fetch
  const realSetTimeout = globalThis.setTimeout
  let calls = 0
  let waits: number[] = []

  function answer(...bodies: unknown[]) {
    globalThis.fetch = (async () => {
      const body = bodies[Math.min(calls, bodies.length - 1)]
      calls += 1
      return { json: async () => body }
    }) as any
  }

  beforeEach(() => {
    calls = 0
    waits = []
    globalThis.setTimeout = ((fn: () => void, ms: number) => {
      waits.push(ms)
      return realSetTimeout(fn, 0)
    }) as any
  })

  afterEach(() => {
    globalThis.fetch = realFetch
    globalThis.setTimeout = realSetTimeout
  })

  it('waits over a second and tries again', async () => {
    answer(LIMITED, LIMITED, LOGS)
    const page = await fetchEtherscanV2Logs(logArgs)
    expect(page.logs).to.have.length(1)
    expect(calls).to.equal(3)
    expect(waits).to.have.length(2)
    expect(Math.min(...waits)).to.be.greaterThan(1000)
  })

  it('covers the block number read too', async () => {
    answer(LIMITED, { jsonrpc: '2.0', id: 1, result: '0x10' })
    expect(await fetchEtherscanBlockNumber(42161, 'test')).to.equal(16)
  })

  it('gives up after a bounded number of tries and reports the limit', async () => {
    answer(LIMITED)
    let message = ''
    await fetchEtherscanV2Logs(logArgs).catch((err) => (message = err.message))
    expect(message).to.match(/rate limit/i)
    expect(calls).to.equal(5)
  })

  it('does not retry any other explorer error', async () => {
    answer({ status: '0', message: 'NOTOK', result: 'Invalid API Key' })
    let message = ''
    await fetchEtherscanV2Logs(logArgs).catch((err) => (message = err.message))
    expect(message).to.equal('Invalid API Key')
    expect(calls).to.equal(1)
  })
})
