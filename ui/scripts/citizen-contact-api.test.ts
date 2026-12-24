import { expect } from 'chai'

type Access = { hasAccess: boolean; indexed?: boolean }
const caller = { userId: 'did:privy:luna', walletAddresses: ['0xabc'] }
let access: Access = { hasAccess: true, indexed: true }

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

describe('/api/citizen/contact', () => {
  let handler: (req: any, res: any) => Promise<any>
  let store: typeof import('../lib/citizen/contactStore')
  const env = { ...process.env }

  before(() => {
    process.env.UPSTASH_REDIS_URL = ''
    process.env.UPSTASH_REDIS_TOKEN = ''
    replaceModule('../middleware/withMiddleware', { default: (fn: unknown) => fn })
    replaceModule('../middleware/authMiddleware', { authMiddleware: () => {} })
    replaceModule('../lib/privy', {
      getPrivyUserData: async (token: string) => (token === 'good' ? caller : null),
    })
    replaceModule('../lib/typeform/hasAccessToResponse', {
      hasAccessToResponse: async () => access,
    })
    store = require('../lib/citizen/contactStore')
    const route = require.resolve('../pages/api/citizen/contact')
    replaced.push([route, require.cache[route]])
    delete require.cache[route]
    handler = require(route).default
  })

  after(() => {
    for (const [file, original] of replaced) {
      if (original) require.cache[file] = original
      else delete require.cache[file]
    }
    Object.assign(process.env, env)
  })

  async function call(method: string, body: unknown, token = 'good') {
    const res: any = {
      setHeader: () => res,
      status: (code: number) => ((res.code = code), res),
      json: (payload: unknown) => ((res.body = payload), res),
    }
    await handler({ method, body, headers: { authorization: `Bearer ${token}` } }, res)
    return res as { code: number; body: any }
  }

  const newContact = async (ownerPrivyUserId = caller.userId) =>
    (await store.saveCitizenContact({ name: 'Luna', email: 'old@example.com', ownerPrivyUserId }))
      .contactId
  const change = (contactId: string) => ({ contactId, name: 'Luna', email: 'New@Example.com' })

  it('changes the email in place for the citizen who owns it', async () => {
    access = { hasAccess: true, indexed: true }
    const contactId = await newContact()
    const res = await call('PUT', change(contactId))
    expect(res.code).to.equal(200)
    expect((await store.readCitizenContact(contactId))?.email).to.equal('new@example.com')
  })

  it('refuses someone else’s contact, indexed or not', async () => {
    const contactId = await newContact('did:privy:someone-else')
    for (const denied of [
      { hasAccess: false, indexed: true },
      { hasAccess: true, indexed: false },
    ]) {
      access = denied
      expect((await call('PUT', change(contactId))).code).to.equal(403)
    }
    expect((await store.readCitizenContact(contactId))?.email).to.equal('old@example.com')
  })

  it('needs a session, a valid address and one of our own contact ids', async () => {
    access = { hasAccess: true, indexed: true }
    const contactId = await newContact()
    expect((await call('PUT', change(contactId), 'bad')).code).to.equal(401)
    expect((await call('PUT', { ...change(contactId), email: 'nope' })).code).to.equal(400)
    expect((await call('PUT', change('typeform-response'))).code).to.equal(400)
    expect((await store.readCitizenContact(contactId))?.email).to.equal('old@example.com')
  })
})
