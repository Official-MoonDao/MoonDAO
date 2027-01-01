import { expect } from 'chai'
import { CK_NETWORK_SIGNUP_TAG_ID } from '../const/config'
import { handler } from '../pages/api/convertkit/tag'

const EMAIL = 'ada@moondao.com'

describe('Newsletter tag API', () => {
  const realFetch = global.fetch
  const realError = console.error
  const realKey = process.env.CONVERT_KIT_API_KEY
  let sent: { url: string; body: any }[]
  let logged: string

  beforeEach(() => {
    sent = []
    logged = ''
    process.env.CONVERT_KIT_API_KEY = 'kit-secret'
    console.error = (...parts: unknown[]) => void (logged += parts.join(' '))
  })
  afterEach(() => {
    global.fetch = realFetch
    console.error = realError
    if (realKey === undefined) delete process.env.CONVERT_KIT_API_KEY
    else process.env.CONVERT_KIT_API_KEY = realKey
  })

  const tag = async (kit: () => Response, request: Record<string, unknown> = {}) => {
    global.fetch = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) })
      return kit()
    }) as typeof fetch
    const out: { status?: number; body?: unknown } = {}
    const res: any = {
      setHeader: () => res,
      status: (code: number) => ((out.status = code), res),
      json: (body: unknown) => ((out.body = body), res),
    }
    const body = { email: EMAIL, tagId: CK_NETWORK_SIGNUP_TAG_ID }
    await handler({ method: 'POST', body, ...request } as any, res)
    return out
  }

  it('tags the address and reports success', async () => {
    const out = await tag(() => new Response('{}'))
    expect(out).to.deep.equal({ status: 200, body: { success: true } })
    expect(sent).to.deep.equal([
      {
        url: `https://api.convertkit.com/v3/tags/${CK_NETWORK_SIGNUP_TAG_ID}/subscribe`,
        body: { api_key: 'kit-secret', email: EMAIL },
      },
    ])
  })

  it('reports 400 when Kit refuses, without logging the address', async () => {
    const out = await tag(() => new Response(`{"message":"bad ${EMAIL}"}`, { status: 422 }))
    expect(out).to.deep.equal({ status: 400, body: { success: false } })
    expect(logged).to.include('422').and.not.include(EMAIL)
  })

  it('reports 502 when Kit is rate limiting, failing or unreachable', async () => {
    for (const status of [429, 500, 503]) {
      const out = await tag(() => new Response('', { status }))
      expect(out, String(status)).to.deep.equal({ status: 502, body: { success: false } })
    }
    const out = await tag(() => {
      throw new Error('network down')
    })
    expect(out.status).to.equal(502)
  })

  it('reports 502 without calling Kit when the key is missing', async () => {
    delete process.env.CONVERT_KIT_API_KEY
    const out = await tag(() => new Response('{}'))
    expect(out.status).to.equal(502)
    expect(sent).to.deep.equal([])
  })

  it('refuses other methods, other tags and empty bodies without calling Kit', async () => {
    for (const request of [
      { method: 'GET' },
      { body: undefined },
      { body: { email: EMAIL, tagId: '1' } },
      { body: { email: 'nope', tagId: CK_NETWORK_SIGNUP_TAG_ID } },
    ]) {
      const out = await tag(() => new Response('{}'), request)
      expect(out).to.deep.equal({ status: 400, body: { success: false } })
    }
    expect(sent).to.deep.equal([])
  })
})
