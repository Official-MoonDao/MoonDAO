import { expect } from 'chai'
import { CITIZENSHIP_GIFT_TAG, EB_TEAM_ID } from '../const/config'

/**
 * Drives the real purchase route. Only sign-in, the chain, the public table,
 * the invite store and the mailer are replaced.
 */

const BUYER = '0x' + 'a'.repeat(40)
const TEAM = '0x' + 'b'.repeat(40)
const LISTING = {
  id: 7,
  teamId: EB_TEAM_ID,
  tag: CITIZENSHIP_GIFT_TAG,
  currency: 'ETH',
  price: '1',
}

describe('Marketplace purchase API', () => {
  let handler: any
  let status: 'success' | 'reverted'
  let invites: string[]
  let mail: string[]
  let hashes = 0
  const restore: (() => void)[] = []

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

  before(function () {
    this.timeout(60_000) // compiles the route
    const pass = async (_req: any, _res: any, next: () => void) => next()
    const route = require.resolve('../pages/api/marketplace/marketplace-purchase')
    const setInterval = global.setInterval
    stub('../middleware/authMiddleware', { authMiddleware: pass })
    stub('../lib/privy', { getPrivyUserData: async () => ({ walletAddresses: [BUYER] }) })
    stub('../lib/thirdweb/serverClient', { serverClient: {} })
    stub('thirdweb', {
      getContract: (options: any) => options,
      readContract: async () => null,
      waitForReceipt: async () => ({ status, from: BUYER, to: TEAM, blockNumber: BigInt(100) }),
    })
    stub('thirdweb/adapters/ethers5', {
      ethers5Adapter: {
        provider: {
          toEthers: () => ({
            getBlockNumber: async () => 101,
            getTransaction: async () => ({ value: '1000000000000000000' }),
          }),
        },
      },
    })
    stub('thirdweb/extensions/erc721', { getOwnedNFTs: async () => [{ id: BigInt(EB_TEAM_ID) }] })
    stub('../lib/tableland/queryTable', { default: async () => [LISTING] })
    stub('../lib/citizen/inviteTokens', {
      generateInviteToken: () => 'gift-token',
      insertMarketplaceGiftTx: async () => true,
      readMarketplaceGiftTx: async () => null,
      peekInvite: async () => null,
      markMarketplaceGiftTxIssued: async () => true,
      createInvite: async (token: string) => invites.push(token),
    })
    stub('../lib/marketplace/vendorEmail', {
      extractEmailFromTypeformAnswers: () => null,
      lookupVendorEmail: async () => 'team@example.com',
      resolveVendorTeamId: () => EB_TEAM_ID,
      safeTransactionApiUrl: () => null,
    })
    stub('../lib/nodemailer/nodemailer', {
      opEmail: 'ops@example.com',
      getMoonDaoGmailTransport: () => ({ sendMail: async ({ to }: any) => mail.push(to) }),
    })
    delete require.cache[route]
    restore.push(() => delete require.cache[route])
    // The route clears its replay list every hour, which would keep the tests running.
    global.setInterval = (() => 0) as any
    try {
      handler = require(route).default
    } finally {
      global.setInterval = setInterval
    }
  })
  after(() => restore.forEach((undo) => undo()))
  beforeEach(() => {
    status = 'success'
    invites = []
    mail = []
  })

  const buy = async (over: Record<string, unknown> = {}) => {
    const out: any = { status: 200 }
    const res: any = {
      status: (code: number) => ((out.status = code), res),
      json: (body: unknown) => ((out.body = body), res),
      send: (body: unknown) => ((out.body = body), res),
    }
    const body = {
      accessToken: 'token',
      email: 'buyer@example.com',
      txHash: `0x${++hashes}`,
      listingId: LISTING.id,
      isGift: true,
      ...over,
    }
    await handler({ method: 'POST', headers: {}, body }, res)
    return out
  }

  it('issues one gift link for a payment that went through', async () => {
    const { status: code, body } = await buy()
    expect(code).to.equal(200)
    expect(body.giftLink).to.contain('/citizen?invite=gift-token')
    expect(invites).to.deep.equal(['gift-token'])
    expect(mail).to.deep.equal(['buyer@example.com', 'team@example.com'])
  })

  it('issues nothing and mails no one when the payment was reverted', async () => {
    status = 'reverted'
    for (const isGift of [true, false]) {
      const { status: code, body } = await buy({ isGift })
      expect(code).to.equal(400)
      expect(body).to.deep.equal({ message: 'This payment did not go through' })
    }
    expect(invites).to.deep.equal([])
    expect(mail).to.deep.equal([])
  })
})
