/// <reference types="mocha" />
import { expect } from 'chai'
import Module from 'module'
import {
  FREE_MONTHS_OPEN,
  FREE_MONTHS_PAUSED_MESSAGE,
  inviteHref,
} from '../lib/citizen/inviteOffer'
import { renderInviteCardSvg } from '../lib/og/inviteCard'

/**
 * Drives the real routes. Sign-in, storage and the chain are replaced, and
 * every transaction is counted: none may go out for a free month.
 */
const ME = '0x00000000000000000000000000000000000000aa'
const REFERRER = '0x00000000000000000000000000000000000000bb'

const loader = Module as any
const real = loader._load
const unreachable = new Proxy({}, { get: (_t, key) => (key === '__esModule' ? true : undefined) })

describe('free months while they are paused', () => {
  let freeMint: any, createInvite: any
  let sent: string[], invites: Record<string, any>, peekMisses: boolean, listed: boolean
  const env = process.env as Record<string, string | undefined>
  const routes = ['../pages/api/mission/freeMint', '../pages/api/operator/create-citizen-invite']

  before(function () {
    if (FREE_MONTHS_OPEN) this.skip()
    this.timeout(60_000) // compiles the routes
    const pass = async (_req: any, _res: any, next: () => void) => next()
    const noMiddleware = { __esModule: true, default: (handler: any) => handler }
    const record = (what: string) => async () => {
      sent.push(what)
      return {}
    }
    const fakes: [RegExp, any][] = [
      [/middleware\/withMiddleware$/, noMiddleware],
      [/middleware\/rateLimit$/, { rateLimit: pass }],
      [/middleware\/isOperator$/, { isOperator: pass }],
      [/lib\/geo$/, { enforceRegionNotRestricted: () => true }],
      [/lib\/privy$/, { addressBelongsToPrivyUser: async () => true }],
      [/thirdweb\/serverClient$/, { serverClient: {} }],
      [/tableland\/queryTable$/, { __esModule: true, default: async () => [] }],
      [
        /referralCaller$/,
        { referralCallerFromToken: async () => ({ userId: 'me', wallets: [ME] }) },
      ],
      [/probeCitizen$/, { probeCitizen: async () => ({ status: 'citizen', tokenId: '1' }) }],
      [
        /referralStore$/,
        {
          referralStorageAvailable: () => true,
          hasClaimedReferralTrial: async () => false,
          claimReferralTrial: async () => true,
          releaseReferralTrial: async () => {},
          takeDailySlot: async () => true,
        },
      ],
      [/referralSettlement$/, { confirmReferral: async () => {}, creditReferral: async () => {} }],
      [
        /trialSettlement$/,
        {
          hasTrialApproval: async () => true,
          recordPendingTrial: record('trial'),
          settleTrial: record('trial'),
          reserveTrialApprovalGas: async () => true,
          releaseTrialApprovalGas: async () => {},
        },
      ],
      [
        /hsm-signer$/,
        {
          getHSMAddress: async () => REFERRER,
          createHSMWallet: async () => ({ address: REFERRER }),
          sendEthFromHSM: record('eth'),
        },
      ],
      [
        /lib\/citizen\/inviteTokens$/,
        {
          peekInvite: async (token: string) => (peekMisses ? null : invites[token] ?? null),
          consumeInvite: async (token: string) => {
            const invite = invites[token] ?? null
            delete invites[token]
            return invite
          },
          restoreInvite: async (token: string, invite: any) => {
            invites[token] = invite
          },
          generateInviteToken: () => 'new',
          createInvite: async (token: string, invite: any) => (invites[token] = invite),
        },
      ],
      [
        /^thirdweb$/,
        {
          createThirdwebClient: () => ({}),
          getContract: (x: any) => x,
          prepareContractCall: (x: any) => x,
          sendAndConfirmTransaction: async ({ transaction }: any) => {
            sent.push(transaction.method)
            return {}
          },
          readContract: async ({ method }: any) =>
            method === 'isWhitelisted' ? listed : BigInt(0),
        },
      ],
      [/^thirdweb\/adapters\/ethers5$/, unreachable],
    ]
    loader._load = function (request: string, ...rest: any[]) {
      const fake = fakes.find(([pattern]) => pattern.test(request))
      return fake ? fake[1] : real.call(this, request, ...rest)
    }
    try {
      for (const route of routes) delete require.cache[require.resolve(route)]
      freeMint = require('../pages/api/mission/freeMint').default
      createInvite = require('../pages/api/operator/create-citizen-invite').default
    } finally {
      loader._load = real
    }
  })
  after(() => {
    // Other specs in this run must not see the fakes.
    for (const route of routes) delete require.cache[require.resolve(route)]
  })
  beforeEach(() => {
    sent = []
    listed = false
    peekMisses = false
    invites = { trial: { createdAt: 1, discountBps: 1000, trialDays: 30 } }
    env.NEXT_PUBLIC_BASE_URL = 'https://moondao.com'
  })

  const send = async (route: any, method: string, { body = {}, token = '' } = {}) => {
    const out: any = { status: 200 }
    const res: any = {
      setHeader: () => res,
      status: (code: number) => ((out.status = code), res),
      json: (json: unknown) => ((out.body = json), res),
    }
    const headers = { authorization: 'Bearer x', 'x-invite-token': token }
    await route({ method, headers, query: { address: ME }, body }, res)
    return out
  }
  const mint = (inviteToken: string) =>
    send(freeMint, 'POST', {
      body: { address: ME, name: 'Ada', image: 'ipfs://a', formId: '1', inviteToken },
    })

  for (const token of [`ref-${REFERRER}`, 'trial']) {
    it(`mints nothing for ${token.slice(0, 5)}, and says why`, async () => {
      const { status, body } = await mint(token)
      expect(status).to.equal(400)
      expect(body).to.deep.equal({ error: FREE_MONTHS_PAUSED_MESSAGE, inviteRejected: true })
      expect(sent).to.deep.equal([])
      const check = await send(freeMint, 'GET', { token })
      expect(check.status).to.equal(400)
      expect(check.body.error).to.equal(FREE_MONTHS_PAUSED_MESSAGE)
    })
  }

  it('keeps a one-time link for later, also when the first lookup misses it', async () => {
    await mint('trial')
    expect(invites.trial.trialDays).to.equal(30)
    peekMisses = true
    const { status, body } = await mint('trial')
    expect(status).to.equal(400)
    expect(body.error).to.equal(FREE_MONTHS_PAUSED_MESSAGE)
    expect(invites.trial.trialDays).to.equal(30)
    expect(sent).to.deep.equal([])
  })

  it('still tells a wallet that joins free anyway that it can', async () => {
    listed = true
    const { status, body } = await send(freeMint, 'GET', { token: 'trial' })
    expect(status).to.equal(200)
    expect(body.data.eligible).to.equal(true)
    expect(body.data.trialDays).to.equal(undefined)
  })

  it('makes no new free-month links, and still makes the others', async () => {
    const trial = await send(createInvite, 'POST', { body: { trialDays: 30 } as any })
    expect(trial.status).to.equal(400)
    expect(trial.body.error).to.equal(FREE_MONTHS_PAUSED_MESSAGE)
    expect(invites.new).to.equal(undefined)
    const half = await send(createInvite, 'POST', { body: { discountBps: 500 } as any })
    expect(half.status).to.equal(200)
    expect(invites.new.discountBps).to.equal(500)
  })

  it('offers no free month on an invite, and the checkout still credits the citizen', () => {
    expect(inviteHref(REFERRER)).to.equal(`/citizen?referredBy=${REFERRER}`)
    expect(inviteHref(REFERRER, true)).to.equal(`/citizen?invite=ref-${REFERRER}`)
    expect(renderInviteCardSvg({ name: 'Ada' })).to.not.match(/free/i)
  })
})
