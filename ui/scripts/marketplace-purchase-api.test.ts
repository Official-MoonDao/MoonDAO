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
  let sent: any[]
  let listing: any
  let counts: Record<string, number>
  let mailWorks: boolean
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
    stub('../lib/privy', {
      getPrivyUserData: async () => ({ userId: 'user', walletAddresses: [BUYER] }),
    })
    stub('../lib/gas/server', {
      reserveCount: async (key: string, limit: number) => {
        if ((counts[key] ?? 0) >= limit) return 'capped'
        counts[key] = (counts[key] ?? 0) + 1
        return { key, amount: 1 }
      },
      releaseAll: async (held: any[]) => held.forEach(({ key }) => counts[key]--),
    })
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
    stub('../lib/tableland/queryTable', {
      default: async (_chain: unknown, statement: string) =>
        /WHERE id = \d+$/.test(statement)
          ? [listing]
          : [{ id: listing.teamId, name: 'Space Mice' }],
    })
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
      isValidEmail: (value: unknown) => String(value).includes('@'),
      lookupVendorEmail: async () => 'team@example.com',
      resolveVendorTeamId: () => EB_TEAM_ID,
      safeTransactionApiUrl: () => null,
    })
    stub('../lib/nodemailer/nodemailer', {
      opEmail: 'ops@example.com',
      getMoonDaoGmailTransport: () => ({
        sendMail: async (message: any) => {
          if (!mailWorks) throw new Error('mailer down')
          mail.push(message.to)
          sent.push(message)
        },
      }),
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
    sent = []
    listing = LISTING
    counts = {}
    mailWorks = true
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

  it('checks a payment even when the browser says the order is free', async () => {
    await buy({ isGift: false, isFree: true })
    expect(sent[1].text).to.contain('Please verify the transaction')
  })

  describe('a listing that is free', () => {
    const FREE = { ...LISTING, tag: '', price: '0', title: 'Poster <b>', shipping: 'false' }
    const order = (over = {}) => buy({ isGift: false, txHash: 'none', ...over })

    beforeEach(() => {
      listing = FREE
    })

    it('sends the order, described by the listing and not by the browser', async () => {
      const { status: code, body } = await order({
        item: 'Something else',
        value: 500,
        teamLink: 'https://example.com',
      })
      expect(code).to.equal(200)
      expect(body).to.deep.equal({ success: true })
      expect(mail).to.deep.equal(['buyer@example.com', 'team@example.com'])
      for (const { text, html } of sent) {
        expect(text).to.contain('Item: Poster <b>').and.to.contain('Value: Free')
        expect(html).to.contain('Poster &lt;b&gt;')
        expect(text + html).not.to.match(/Something else|https:\/\/example\.com|undefined/)
      }
      expect(sent[0].text).to.contain('/team/space-mice')
      expect(sent[1].text).to.contain('no payment to check').and.to.contain(BUYER)
    })

    it('takes one order a day for each listing', async () => {
      await order()
      const { status: code, body } = await order()
      expect(code).to.equal(409)
      expect(body.message).to.contain('You already ordered this today')
      expect(mail).to.have.length(2)
    })

    it('can be ordered again when no email got out', async () => {
      mailWorks = false
      expect((await order()).status).to.equal(500)
      mailWorks = true
      expect((await order()).status).to.equal(200)
    })

    it('never lets a listing with a price, a gift or an ended listing through', async () => {
      const refused: [object, object?][] = [
        [{ ...FREE, price: '20' }],
        [{ ...FREE, price: '' }],
        [{ ...FREE, tag: CITIZENSHIP_GIFT_TAG }],
        [FREE, { isGift: true }],
        [{ ...FREE, endTime: 1 }],
        [FREE, { email: 'nobody' }],
      ]
      for (const [row, over] of refused) {
        listing = row
        expect((await order(over)).status).to.equal(400)
      }
      expect(invites).to.deep.equal([])
      expect(mail).to.deep.equal([])
    })
  })
})
