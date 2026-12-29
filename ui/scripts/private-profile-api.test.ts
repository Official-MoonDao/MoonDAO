import { expect } from 'chai'
import sharp from 'sharp'
import { Readable } from 'stream'

/**
 * Drives the real private-profile routes. Only sign-in, the chain, and the
 * public table are replaced, so ownership and region rules run as written.
 */

const ALICE = {
  userId: 'did:privy:alice',
  wallets: ['0x' + 'a'.repeat(40)],
  emails: ['alice@example.com'],
}
const BOB = {
  userId: 'did:privy:bob',
  wallets: ['0x' + 'b'.repeat(40)],
  emails: ['alice@example.com'],
}
const profile = {
  name: 'Alice Martin',
  email: 'alice@example.com',
  bio: 'Hello',
  city: 'Lyon',
  isPublic: false,
  newsletter: false,
}

describe('Private profile API', () => {
  let routes: Record<'profile' | 'photo' | 'image', any>
  let store: typeof import('@/lib/citizen/privateProfile/store')
  let placeholder = true
  let caller: typeof ALICE | null
  let owned: Record<string, number>
  const restore: (() => void)[] = []

  const stub = (path: string, values: Record<string, unknown>) => {
    const id = require.resolve(path)
    const previous = require.cache[id]
    require.cache[id] = { id, filename: id, loaded: true, exports: values } as any
    restore.push(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
  }

  before(function () {
    this.timeout(30_000) // compiles the routes
    const pass = async (_req: any, _res: any, next: () => void) => next()
    stub('../middleware/authMiddleware', { authMiddleware: pass })
    stub('../middleware/rateLimit', { rateLimit: pass })
    stub('../lib/citizen/privateProfile/placeholderRow', {
      queryPlaceholderRow: async () => placeholder,
    })
    stub('../lib/citizen/privateProfile/request', {
      readCaller: async () => caller,
      ownedCitizenId: async (wallet: string) => owned[wallet] ?? null,
      ownedCitizens: async (wallets: string[]) =>
        wallets.filter((w) => owned[w]).map((wallet) => ({ wallet, tokenId: owned[wallet] })),
    })
    for (const path of [
      '../lib/citizen/privateProfile/owner',
      '../pages/api/citizen/private-profile/index',
      '../pages/api/citizen/private-profile/photo',
      '../pages/api/citizen/private-photo/[tokenId]',
    ]) {
      delete require.cache[require.resolve(path)]
    }
    store = require('../lib/citizen/privateProfile/store')
    routes = {
      profile: require('../pages/api/citizen/private-profile/index').default,
      photo: require('../pages/api/citizen/private-profile/photo').default,
      image: require('../pages/api/citizen/private-photo/[tokenId]').default,
    }
  })
  after(() => {
    restore.forEach((undo) => undo())
    store.setProfileDbForTests(null)
    delete process.env.NEXT_PUBLIC_EUROPE_SIGNUP
  })
  beforeEach(() => {
    process.env.NEXT_PUBLIC_EUROPE_SIGNUP = 'true'
    store.setProfileDbForTests(store.createMemoryDb())
    caller = ALICE
    owned = {}
    placeholder = true
  })

  const send = async (route: keyof typeof routes, method: string, over: any = {}) => {
    const req: any = over.raw ? Readable.from([over.raw]) : {}
    Object.assign(req, {
      method,
      headers: { 'x-vercel-ip-country': 'FR', ...over.headers },
      query: over.query ?? {},
      body: over.body,
    })
    const out: any = { status: 200, headers: {} }
    const res: any = {
      setHeader: (k: string, v: string) => (out.headers[k.toLowerCase()] = v),
      status: (code: number) => ((out.status = code), res),
      json: (body: unknown) => ((out.body = body), res),
      send: (body: unknown) => ((out.body = body), res),
      end: () => res,
    }
    await routes[route](req, res)
    return out
  }
  const signUp = (over: any = {}) =>
    send('profile', 'POST', {
      body: { wallet: ALICE.wallets[0], profile: { ...profile, ...over.profile }, ...over.body },
      headers: over.headers,
    })

  it('saves before payment and links after the mint', async () => {
    expect((await signUp()).status).to.equal(200)
    expect((await send('profile', 'GET')).body).to.deep.equal({ state: 'none' })
    owned[ALICE.wallets[0]] = 271
    const { body, headers } = await send('profile', 'GET')
    expect(body.state).to.equal('active')
    expect(body.profile.name).to.equal('Alice Martin')
    expect(headers['cache-control']).to.equal('private, no-store')
  })

  it('refuses signup when closed, for another wallet, or for a citizen', async () => {
    process.env.NEXT_PUBLIC_EUROPE_SIGNUP = 'false'
    expect((await signUp()).status).to.equal(451)
    process.env.NEXT_PUBLIC_EUROPE_SIGNUP = 'true'
    expect((await signUp({ body: { wallet: BOB.wallets[0] } })).status).to.equal(403)
    owned[ALICE.wallets[0]] = 9
    expect((await signUp()).status).to.equal(409)
  })

  it('requires sign-in for everything', async () => {
    caller = null
    for (const method of ['POST', 'GET', 'PATCH', 'DELETE']) {
      expect((await send('profile', method, { body: {} })).status).to.equal(401)
    }
    expect((await send('photo', 'POST', { raw: Buffer.from('x') })).status).to.equal(401)
  })

  it("keeps one citizen away from another's profile", async () => {
    await signUp()
    owned[ALICE.wallets[0]] = 271
    await send('profile', 'GET')
    caller = BOB
    expect((await send('profile', 'GET')).body).to.deep.equal({ state: 'none' })
    expect((await send('profile', 'PATCH', { body: profile })).status).to.equal(404)
    expect((await send('profile', 'DELETE')).status).to.equal(404)
    expect((await store.readProfile(271))?.status).to.equal('active')
  })

  it('edits, exports, erases, and lets the owner start again', async () => {
    await signUp()
    owned[ALICE.wallets[0]] = 271
    const edited = await send('profile', 'PATCH', { body: { ...profile, name: 'Al' } })
    expect(edited.body.profile.name).to.equal('Al')
    const data = (await send('profile', 'GET', { query: { download: '1' } })).body
    expect(data).to.include({ tokenId: 271, email: 'alice@example.com', country: 'FR' })
    expect((await send('profile', 'DELETE')).body.state).to.equal('erased')
    expect((await send('profile', 'GET')).body).to.deep.equal({ state: 'erased', tokenId: 271 })
    const back = await send('profile', 'PATCH', { body: { ...profile, name: 'Back' } })
    expect(back.body.profile).to.include({ name: 'Back', isPublic: false })
  })

  it('serves a hidden photo to its owner only, and to everyone once public', async () => {
    const raw = await sharp({
      create: { width: 30, height: 30, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer()
    await signUp()
    expect((await send('photo', 'POST', { raw, query: { for: 'signup' } })).status).to.equal(200)
    owned[ALICE.wallets[0]] = 271
    const { image } = (await send('profile', 'GET')).body.profile
    const link = new URL(image, 'https://x.test')
    const signed = { tokenId: '271', ...Object.fromEntries(link.searchParams) }
    const bare = { tokenId: '271', v: link.searchParams.get('v') }

    const mine = await send('image', 'GET', { query: signed })
    expect(mine.status).to.equal(200)
    expect(mine.headers['cache-control']).to.equal('private, no-store')
    expect((await send('image', 'GET', { query: bare })).status).to.equal(404)

    await send('profile', 'PATCH', { body: { ...profile, isPublic: true } })
    expect((await send('image', 'GET', { query: bare })).status).to.equal(200)
    await send('profile', 'DELETE')
    expect((await send('image', 'GET', { query: bare })).status).to.equal(404)
    expect((await send('image', 'GET', { query: signed })).status).to.equal(404)
  })

  it('does not attach a leftover signup to a regular citizenship', async () => {
    await signUp()
    owned[ALICE.wallets[0]] = 271
    placeholder = false
    expect((await send('profile', 'GET')).body).to.deep.equal({ state: 'none' })
    expect(await store.readProfile(271)).to.equal(null)
  })

  it('knows whether the email is one they sign in with', async () => {
    await signUp({ profile: { email: 'someone-else@example.com' } })
    owned[ALICE.wallets[0]] = 271
    await send('profile', 'GET')
    expect(((await store.readProfile(271)) as any).emailVerified).to.equal(false)
    await send('profile', 'PATCH', { body: profile })
    expect(((await store.readProfile(271)) as any).emailVerified).to.equal(true)
  })

  it('says so when it may not unsubscribe an address', async () => {
    const someone = { ...profile, email: 'someone-else@example.com', newsletter: true }
    await signUp({ profile: someone })
    owned[ALICE.wallets[0]] = 271
    await send('profile', 'GET')
    const left = await send('profile', 'PATCH', { body: { ...someone, newsletter: false } })
    expect(left.body.unsubscribeByLink).to.equal(true)
    const again = await send('profile', 'PATCH', { body: { ...someone, newsletter: false } })
    expect(again.body.unsubscribeByLink).to.equal(false)
  })

  it('rejects a file that is not a photo', async () => {
    await signUp()
    const res = await send('photo', 'POST', { raw: Buffer.from('nope'), query: { for: 'signup' } })
    expect(res.status).to.equal(400)
  })
})
