import { expect } from 'chai'
import { bearerToken, headerOrBodyToken } from '../lib/privy/requestAuth'
import { transactionAge } from '../lib/utils/blocks'

/** The checks the swap, card, gas and purchase routes share. Redis and Privy are replaced. */

const OWNED = '0x' + 'aB'.repeat(20)
const OTHER = '0x' + 'cd'.repeat(20)
const SWAP = { address: OWNED, fromToken: 'USDC', toToken: 'ETH', amount: '1.5' }

describe('Payment route checks', () => {
  const restore: (() => void)[] = []
  const counts: Record<string, number> = {}
  let redisDown = false
  let gas: typeof import('../lib/gas/server')
  let swap: typeof import('../lib/privy/swapRequest')

  const stub = (path: string, values: Record<string, unknown>) => {
    const id = require.resolve(path)
    const previous = require.cache[id]
    const exports = { __esModule: true, ...values }
    require.cache[id] = { id, filename: id, loaded: true, exports } as any
    restore.push(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
  }
  const load = (path: string) => {
    const id = require.resolve(path)
    const previous = require.cache[id]
    delete require.cache[id]
    restore.push(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
    return require(id)
  }

  before(function () {
    this.timeout(60_000) // compiles the signer and swap modules
    const add = async (key: string, by: number) => {
      if (redisDown) throw new Error('Redis is down')
      return (counts[key] = (counts[key] ?? 0) + by)
    }
    stub('@upstash/redis', {
      Redis: class {
        incr = (key: string) => add(key, 1)
        decrby = (key: string, by: number) => add(key, -by)
        expire = async () => 1
      },
    })
    stub('../lib/google/hsm-signer', { sendEthFromHSM: async () => '0xtx' })
    stub('../lib/privy', {
      getPrivyUserData: async (token: string) =>
        token === 'good' ? { walletAddresses: [OWNED.toLowerCase()], userData: {} } : null,
    })
    const swaps = require('../lib/privy/swaps')
    stub('../lib/privy/swaps', {
      PrivySwapError: swaps.PrivySwapError,
      resolveWalletId: async (_user: unknown, address: string) => `id of ${address}`,
    })
    gas = load('../lib/gas/server')
    swap = load('../lib/privy/swapRequest')
  })
  after(() => restore.reverse().forEach((undo) => undo()))
  beforeEach(() => {
    redisDown = false
    for (const key of Object.keys(counts)) delete counts[key]
  })

  const refusal = async (attempt: () => unknown) => {
    try {
      await attempt()
    } catch (err: any) {
      return [err.status, err.userMessage]
    }
    throw new Error('expected a refusal')
  }

  it('takes a token from the body only where the route allows it', () => {
    const request = (authorization?: string, accessToken?: unknown) =>
      ({ headers: { authorization }, body: { accessToken } } as any)
    expect(bearerToken(request('Bearer abc', 'body'))).to.equal('abc')
    expect(bearerToken(request(undefined, 'body'))).to.equal(null)
    expect(headerOrBodyToken(request('Bearer abc', 'body'))).to.equal('abc')
    expect(headerOrBodyToken(request(undefined, 'body'))).to.equal('body')
    expect(headerOrBodyToken(request(undefined, 5))).to.equal(null)
    // An empty header is a failed sign-in, not a reason to look elsewhere.
    expect(headerOrBodyToken(request('Bearer ', 'body'))).to.equal('')
  })

  it('reads a swap and refuses one it cannot make', async () => {
    const { pair, baseAmount } = swap.parseSwapRequest(SWAP)
    expect([pair.from.key, pair.to.key, baseAmount]).to.deep.equal(['USDC', 'ETH', '1500000'])

    for (const [change, message] of [
      [{ address: '0x12' }, 'A valid wallet address is required.'],
      [{ chainId: 1 }, 'Swaps are currently supported on Arbitrum only.'],
      [{ amount: undefined }, 'Enter a valid amount.'],
      [{ toToken: 'DOGE' }, 'Unsupported token: DOGE'],
    ] as const) {
      const refused = await refusal(() => swap.parseSwapRequest({ ...SWAP, ...change }))
      expect(refused).to.deep.equal([400, message])
    }
  })

  it('only hands out a wallet to the person who owns it', async () => {
    const resolve = (token: string | null, address: string) =>
      swap.resolveOwnedWalletId(token, address, 'Sign in first.')
    expect(await resolve('good', OWNED)).to.equal(`id of ${OWNED}`)
    expect(await refusal(() => resolve(null, OWNED))).to.deep.equal([401, 'Sign in first.'])
    expect((await refusal(() => resolve('stale', OWNED)))[0]).to.equal(401)
    expect((await refusal(() => resolve('good', OTHER)))[0]).to.equal(403)
  })

  it('counts a gas top-up against every limit, or none when one is used up', async () => {
    const limits = [
      { key: 'wallet', limit: 3 },
      { key: 'everyone', limit: 1 },
    ]
    const held = await gas.reserveCounts(limits)
    expect(counts).to.deep.equal({ wallet: 1, everyone: 1 })

    expect(await gas.reserveCounts(limits)).to.equal('capped')
    expect(counts).to.deep.equal({ wallet: 1, everyone: 1 })

    await gas.releaseAll(held as Exclude<typeof held, 'capped'>)
    expect(counts).to.deep.equal({ wallet: 0, everyone: 0 })
  })

  it('throws when the gas counter is unreachable, so each route can decide', async () => {
    redisDown = true
    let message = ''
    await gas.reserveCounts([{ key: 'wallet', limit: 3 }]).catch((err) => (message = err.message))
    expect(message).to.equal('Redis is down')
  })

  it('calls a transaction too old once more blocks have passed than fit in the limit', async () => {
    const provider = { getBlockNumber: async () => 1_150 }
    const age = (block: bigint) => transactionAge(provider, { name: 'Arbitrum' }, block, 10)
    expect(await age(1_000n)).to.deep.equal({ blocks: 150, maxBlocks: 150, tooOld: false })
    expect((await age(999n)).tooOld).to.equal(true)
  })
})
