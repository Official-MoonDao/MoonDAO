import { expect } from 'chai'

/** Drives the real route. Only sign-in, the chain, the public tables and storage are replaced. */
describe('Deleting a team picture API', () => {
  const originalFetch = global.fetch
  const restore: (() => void)[] = []
  let handler: any
  let managesTeam: boolean
  let picture: string
  let teams: object[]
  let listings: object[]
  let deleted: string[]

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
    const route = require.resolve('../pages/api/ipfs/unpinTeamImage')
    stub('../middleware/authMiddleware', {
      authMiddleware: async (_req: any, _res: any, next: () => void) => next(),
    })
    stub('../lib/privy', { getPrivyUserData: async () => ({ walletAddresses: ['0xa'] }) })
    stub('../lib/thirdweb/serverClient', { serverClient: {} })
    stub('thirdweb', {
      getContract: (options: any) => options,
      readContract: async ({ method }: any) => (method === 'isManager' ? managesTeam : 'TEAMS'),
    })
    stub('../lib/tableland/queryTable', {
      default: async (_chain: unknown, statement: string) => {
        if (statement.includes('WHERE id = 4')) return [{ image: picture }]
        return statement.includes('FROM TEAMS') ? teams : listings
      },
    })
    delete require.cache[route]
    restore.push(() => delete require.cache[route])
    handler = require(route).default
  })
  after(() => {
    restore.forEach((undo) => undo())
    global.fetch = originalFetch
  })
  beforeEach(() => {
    managesTeam = true
    picture = 'ipfs://QmOld'
    teams = [{ id: 4 }]
    listings = []
    deleted = []
    global.fetch = (async (url: string) => {
      deleted.push(url)
      return { ok: true }
    }) as any
  })

  const remove = async (body: object = {}) => {
    const out: any = {}
    const res: any = {
      status: (code: number) => ((out.status = code), res),
      json: (payload: unknown) => ((out.body = payload), res),
    }
    const request = { teamId: 4, image: 'ipfs://QmOld', accessToken: 'token', ...body }
    await handler({ method: 'POST', headers: {}, body: request }, res)
    return out
  }

  it('deletes the picture a team still shows', async () => {
    expect(await remove()).to.deep.equal({ status: 200, body: { unpinned: true } })
    expect(deleted).to.deep.equal(['https://api.pinata.cloud/pinning/unpin/QmOld'])
  })

  it('leaves a picture that is new or used somewhere else', async () => {
    const kept = { status: 200, body: { unpinned: false } }
    picture = 'ipfs://QmNew'
    expect(await remove()).to.deep.equal(kept)
    picture = 'ipfs://QmOld'
    teams = [{ id: 4 }, { id: 5 }]
    expect(await remove()).to.deep.equal(kept)
    teams = [{ id: 4 }]
    listings = [{ id: 1 }]
    expect(await remove()).to.deep.equal(kept)
    expect(deleted).to.deep.equal([])
  })

  it('refuses anyone who does not manage the team, and ids that are not numbers', async () => {
    managesTeam = false
    expect((await remove()).status).to.equal(401)
    managesTeam = true
    expect((await remove({ teamId: '4 OR 1=1' })).status).to.equal(400)
    expect((await remove({ teamId: undefined })).status).to.equal(400)
    expect(deleted).to.deep.equal([])
  })
})
