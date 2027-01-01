import { expect } from 'chai'
import type { createTxNotificationHandler } from '../lib/notifications/txNotificationRoute'

const WALLET = '0x00000000000000000000000000000000000000a1'
const CONTRACT = '0x00000000000000000000000000000000000000c1'
const CHAIN = { id: 42161, name: 'Arbitrum One' } as any

let receipt: any
let currentBlock: number
let discordOk: boolean
let posted: { url: string; body: any }[]

const replaced: [string, NodeModule | undefined][] = []
function replaceModule(id: string, exports: Record<string, unknown>) {
  const file = require.resolve(id)
  replaced.push([file, require.cache[file]])
  require.cache[file] = {
    id: file,
    filename: file,
    exports: { __esModule: true, ...exports },
    loaded: true,
  } as unknown as NodeModule
}

describe('on-chain notification route', () => {
  const originalFetch = global.fetch
  const originalError = console.error
  let route: typeof import('../lib/notifications/txNotificationRoute')
  let handler: ReturnType<typeof createTxNotificationHandler>

  before(() => {
    replaceModule('thirdweb', { waitForReceipt: async () => receipt })
    replaceModule('thirdweb/adapters/ethers5', {
      ethers5Adapter: {
        provider: { toEthers: () => ({ getBlockNumber: async () => currentBlock }) },
      },
    })
    replaceModule('../lib/thirdweb/serverClient', { serverClient: {} })
    replaceModule('../lib/privy', {
      getPrivyUserData: async (token: string) =>
        token === 'good' ? { walletAddresses: [WALLET.toUpperCase().replace('0X', '0x')] } : null,
    })
    replaceModule('../lib/tableland/queryTable', {
      default: async () => [{ name: 'Luna', id: 7, image: 'ipfs://picture', owner: WALLET }],
    })
    const file = require.resolve('../lib/notifications/txNotificationRoute')
    replaced.push([file, require.cache[file]])
    delete require.cache[file]
    route = require(file)
    console.error = () => {}
  })

  after(() => {
    for (const [file, original] of replaced) {
      if (original) require.cache[file] = original
      else delete require.cache[file]
    }
    global.fetch = originalFetch
    console.error = originalError
  })

  beforeEach(() => {
    receipt = { status: 'success', from: WALLET, to: CONTRACT, blockNumber: 1000n }
    currentBlock = 1001
    discordOk = true
    posted = []
    global.fetch = (async (url: string, init: any) => {
      posted.push({ url, body: JSON.parse(init.body) })
      return { ok: discordOk }
    }) as any
    handler = route.createTxNotificationHandler({
      chain: CHAIN,
      label: 'vote',
      validate: ({ kind }) => (kind === 'bad' ? 'Invalid kind' : null),
      expectedContract: () => CONTRACT,
      wrongContractMessage: 'Wrong contract',
      buildMessage: ({ voterDisplay, voterCitizen }) => ({
        content: `${voterDisplay} voted`,
        picturedCitizens: [null, voterCitizen],
      }),
    })
  })

  async function call(body: unknown = { txHash: '0x1', accessToken: 'good' }, method = 'POST') {
    const res: any = {
      status: (code: number) => ((res.code = code), res),
      json: (payload: unknown) => ((res.body = payload), res),
    }
    await handler({ method, body }, res)
    return `${res.code} ${res.body.message ?? 'ok'}`
  }

  it('posts the message with the citizen’s picture', async () => {
    expect(await call()).to.equal('200 ok')
    expect(posted).to.have.length(1)
    const [embed] = posted[0].body.embeds
    expect(embed.description).to.match(/^\[Luna\]\(.*\/citizen\/luna-7\) voted$/)
    expect(embed.thumbnail.url).to.equal('https://ipfs.io/ipfs/picture')
  })

  it('refuses a transaction it cannot tie to the user, the contract or the moment', async () => {
    receipt.from = CONTRACT
    expect(await call()).to.equal('403 Transaction sender does not match authenticated user')

    receipt = { ...receipt, from: WALLET, to: WALLET }
    expect(await call()).to.equal('400 Wrong contract')

    receipt.to = CONTRACT
    currentBlock = 10_000_000
    expect(await call()).to.equal('400 Transaction is too old')

    expect(posted).to.have.length(0)
  })

  it('says nothing about a transaction that failed', async () => {
    receipt.status = 'reverted'
    expect(await call()).to.equal('400 Transaction did not go through')
    expect(posted).to.have.length(0)
  })

  it('refuses a bad request before it reads the chain', async () => {
    receipt = null
    expect(await call(undefined, 'GET')).to.equal('405 Method not allowed')
    expect(await call({ txHash: '0x1' })).to.equal('400 Missing required fields')
    expect(await call({ txHash: '0x1', accessToken: 'bad' })).to.equal('400 Invalid access token')
    expect(await call({ txHash: '0x1', accessToken: 'good', kind: 'bad' })).to.equal(
      '400 Invalid kind'
    )
    expect(await call()).to.equal('400 Transaction not found')
  })

  it('announces a transaction once, but lets a failed post be tried again', async () => {
    discordOk = false
    expect(await call()).to.equal('400 Failed to send message to Discord')
    discordOk = true
    expect(await call()).to.equal('200 ok')
    expect(await call()).to.equal('400 This transaction has already been processed')
    expect(posted).to.have.length(2)
  })
})
