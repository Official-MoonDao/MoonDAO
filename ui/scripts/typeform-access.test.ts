/// <reference types="node" />
import { expect } from 'chai'

const OWNER = '0x1111111111111111111111111111111111111111'
const STRANGER = '0x2222222222222222222222222222222222222222'
const ID = 'abc123def456'
const FORM = 'citizenForm'

type Row = { id: number; formId: string }
type Reply = { status: number; body: any }

describe('Typeform response access', () => {
  const replaced = new Map<string, NodeModule | undefined>()
  const env = { ...process.env }
  const realFetch = global.fetch
  let wallet = OWNER
  let citizens: Row[] = []
  let lookupFails = false
  let calls: string[] = []

  function stub(id: string, exports: object) {
    const file = require.resolve(id)
    replaced.set(file, require.cache[file])
    require.cache[file] = { id: file, filename: file, exports, loaded: true } as NodeModule
  }

  function fresh(id: string) {
    const file = require.resolve(id)
    replaced.set(file, require.cache[file])
    delete require.cache[file]
  }

  before(function () {
    this.timeout(60000)
    process.env.TYPEFORM_PERSONAL_ACCESS_TOKEN = 'test'
    process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID = FORM
    stub('../middleware/withMiddleware', { __esModule: true, default: (h: unknown) => h })
    stub('../middleware/authMiddleware', { authMiddleware: () => undefined })
    stub('../lib/privy', {
      getPrivyUserData: async () => ({ userId: 'did:privy:test', walletAddresses: [wallet] }),
    })
    stub('../lib/thirdweb/serverClient', { serverClient: {} })
    stub('thirdweb', {
      ...require('thirdweb'),
      getContract: () => ({}),
      readContract: async ({ method, params }: { method: string; params: string[] }) => {
        if (method === 'getTableName') return 'TABLE'
        if (method === 'isManager') return false
        if (params[0] === OWNER) return BigInt(4)
        throw new Error('No token owned')
      },
    })
    let team = true
    stub('../lib/tableland/queryTable', {
      __esModule: true,
      default: async (_chain: unknown, sql: string) => {
        if (lookupFails) throw new Error('Too Many Requests')
        team = !team
        return team ? citizens.filter((row) => sql.endsWith(`formId = '${row.formId}'`)) : []
      },
    })
    global.fetch = (async (url: string, init?: RequestInit) => {
      calls.push(init?.method ?? 'GET')
      const found = new URL(url).searchParams.get('included_response_ids') === ID
      const items = found ? [{ answers: [{ type: 'email', email: 'ada@example.com' }] }] : []
      return { ok: true, status: 200, json: async () => ({ total_items: items.length, items }) }
    }) as unknown as typeof fetch
    fresh('../lib/typeform/hasAccessToResponse')
    fresh('../pages/api/typeform/response')
    fresh('../pages/api/typeform/delete-response')
    require('../pages/api/typeform/response')
    require('../pages/api/typeform/delete-response')
  })

  after(() => {
    global.fetch = realFetch
    process.env = env
    for (const [file, module] of replaced) {
      if (module) require.cache[file] = module
      else delete require.cache[file]
    }
  })

  beforeEach(() => {
    wallet = OWNER
    citizens = [{ id: 4, formId: ID }]
    lookupFails = false
    calls = []
  })

  async function post(route: 'response' | 'delete-response', body: object): Promise<Reply> {
    const reply: Reply = { status: 0, body: undefined }
    const res = {
      setHeader: () => res,
      status: (code: number) => ((reply.status = code), res),
      json: (value: unknown) => ((reply.body = value), res),
      send: (value: unknown) => ((reply.body = value), res),
    }
    const handler = require(`../pages/api/typeform/${route}`).default
    await handler({ method: 'POST', headers: {}, body: { accessToken: 't', ...body } }, res)
    return reply
  }

  it('lets a citizen read and delete their own response', async () => {
    const read = await post('response', { formId: FORM, responseId: ID })
    expect(read.status).to.equal(200)
    expect(read.body.answers[0].email).to.equal('ada@example.com')
    expect((await post('delete-response', { formId: FORM, responseId: ID })).status).to.equal(200)
    expect(calls).to.include('DELETE')
  })

  it('refuses anyone else', async () => {
    wallet = STRANGER
    expect((await post('response', { formId: FORM, responseId: ID })).status).to.equal(401)
    expect((await post('delete-response', { formId: FORM, responseId: ID })).status).to.equal(401)
    expect(calls).to.deep.equal([])
  })

  const malformed: [string, object][] = [
    ['an id with punctuation', { formId: FORM, responseId: `${ID}.` }],
    ['an id with spaces', { formId: FORM, responseId: `${ID} ` }],
    ['an id in capitals', { formId: FORM, responseId: ID.toUpperCase() }],
    ['an id that is not text', { formId: FORM, responseId: [ID] }],
    ['an unknown form', { formId: 'someOtherForm', responseId: ID }],
  ]
  for (const [name, body] of malformed) {
    it(`rejects ${name}`, async () => {
      wallet = STRANGER
      for (const route of ['response', 'delete-response'] as const) {
        expect((await post(route, body)).status).to.equal(400)
      }
      expect((await post('response', { ...body, onboarding: true })).status).to.equal(400)
      expect(calls).to.deep.equal([])
    })
  }

  it('refuses when a second row names the same response', async () => {
    citizens = [
      { id: 4, formId: ID },
      { id: 9, formId: ID },
    ]
    expect((await post('response', { formId: FORM, responseId: ID })).status).to.equal(401)
  })

  it('refuses when the table cannot be read', async () => {
    lookupFails = true
    expect((await post('response', { formId: FORM, responseId: ID })).status).to.equal(401)
    expect((await post('delete-response', { formId: FORM, responseId: ID })).status).to.equal(401)
    expect(calls).to.deep.equal([])
  }).timeout(20000)
})
