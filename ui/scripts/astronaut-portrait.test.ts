/// <reference types="node" />
/// <reference types="mocha" />
import { expect } from 'chai'
import {
  ASTRONAUT_PORTRAIT_PROMPT,
  buildPortraitRequest,
  generatePortrait,
  MAX_PORTRAIT_INPUT_BYTES,
  MAX_PORTRAIT_OUTPUT_BYTES,
  parsePortraitResponse,
  PORTRAIT_FALLBACK_MODEL,
  PORTRAIT_MODEL,
  portraitServerTiming,
  readBodyWithLimit,
  selectGatewayToken,
  sniffImageType,
  validatePortraitHeaders,
  validatePortraitPhoto,
  type PortraitModel,
} from '@/lib/image-generator/astronautPortrait'
import { previewModelOverride } from '@/lib/image-generator/portraitModelOverride'
import {
  AUTO_CROP_OBJECT_POSITION,
  computeAutoSquareCrop,
  computeScaledSquareCrop,
} from '@/lib/onboarding/cropGeometry'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9])
const WEBP = Buffer.from('RIFF0000WEBPVP8 ', 'ascii')
const SECRET = 'sk-secret-token'

const chatModel: PortraitModel = { id: 'google/chat-model', transport: 'chat' }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const imageResponse = (bytes: Buffer = PNG) =>
  json({ data: [{ b64_json: bytes.toString('base64') }] })

function stubFetch(...replies: Array<Response | Error | 'hang'>) {
  const calls: Array<{ url: string; init: RequestInit; body: any }> = []
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) })
    const reply = replies[calls.length - 1]
    if (reply === 'hang') return new Promise<Response>(() => {})
    if (reply instanceof Error) throw reply
    return reply
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}

describe('astronaut portrait: gateway credentials', () => {
  it('prefers the API key, then the request OIDC token, then the local OIDC token', () => {
    const env = { AI_GATEWAY_API_KEY: 'key', VERCEL_OIDC_TOKEN: 'local' }
    const headers = { 'x-vercel-oidc-token': 'header' }
    expect(selectGatewayToken(env, headers)).to.equal('key')
    expect(selectGatewayToken({ VERCEL_OIDC_TOKEN: 'local' }, headers)).to.equal('header')
    expect(selectGatewayToken({ VERCEL_OIDC_TOKEN: 'local' }, {})).to.equal('local')
  })

  it('is null when every source is missing or blank', () => {
    expect(selectGatewayToken({}, {})).to.equal(null)
    expect(selectGatewayToken({ AI_GATEWAY_API_KEY: '  ' }, {})).to.equal(null)
  })
})

describe('astronaut portrait: upload validation', () => {
  it('recognises image types by their first bytes', () => {
    expect(sniffImageType(JPEG)).to.equal('image/jpeg')
    expect(sniffImageType(PNG)).to.equal('image/png')
    expect(sniffImageType(WEBP)).to.equal('image/webp')
    expect(sniffImageType(Buffer.from('<svg></svg>'))).to.equal(null)
    expect(sniffImageType(Buffer.alloc(0))).to.equal(null)
  })

  it('rejects other content types and a declared oversize body', () => {
    expect(validatePortraitHeaders({ 'content-type': 'image/jpeg' })).to.equal(null)
    expect(validatePortraitHeaders({ 'content-type': 'IMAGE/JPEG; q=1' })).to.equal(null)
    expect(validatePortraitHeaders({ 'content-type': 'image/png' })).to.equal('unsupported-type')
    expect(validatePortraitHeaders({})).to.equal('unsupported-type')
    expect(
      validatePortraitHeaders({
        'content-type': 'image/jpeg',
        'content-length': String(MAX_PORTRAIT_INPUT_BYTES + 1),
      })
    ).to.equal('too-large')
  })

  it('rejects bytes that are not a JPEG, whatever the header said', () => {
    expect(validatePortraitPhoto(JPEG)).to.equal(null)
    expect(validatePortraitPhoto(PNG)).to.equal('invalid-image')
    expect(validatePortraitPhoto(Buffer.alloc(0))).to.equal('invalid-image')
  })

  it('stops keeping a body once it passes the cap', async () => {
    async function* body() {
      yield Buffer.alloc(6, 1)
      yield Buffer.alloc(6, 2)
    }
    expect((await readBodyWithLimit(body(), 12))?.byteLength).to.equal(12)
    expect(await readBodyWithLimit(body(), 11)).to.equal(null)
  })
})

describe('astronaut portrait: gateway request and response', () => {
  it('builds an Images API edit request', () => {
    const { url, init } = buildPortraitRequest(PORTRAIT_MODEL, JPEG, SECRET)
    expect(url).to.equal('https://ai-gateway.vercel.sh/v1/images/edits')
    expect((init.headers as any).Authorization).to.equal(`Bearer ${SECRET}`)
    expect(JSON.parse(String(init.body))).to.deep.equal({
      model: PORTRAIT_MODEL.id,
      prompt: ASTRONAUT_PORTRAIT_PROMPT,
      images: [{ image_url: `data:image/jpeg;base64,${JPEG.toString('base64')}` }],
    })
  })

  it('builds a chat request that asks for an image back', () => {
    const { url, init } = buildPortraitRequest(chatModel, JPEG, SECRET)
    const body = JSON.parse(String(init.body))
    expect(url).to.equal('https://ai-gateway.vercel.sh/v1/chat/completions')
    expect(body.modalities).to.deep.equal(['text', 'image'])
    expect(body.messages[0].content[1].image_url.url).to.match(/^data:image\/jpeg;base64,/)
  })

  it('reads inline images from both response shapes', () => {
    const b64 = PNG.toString('base64')
    expect(parsePortraitResponse('edits', { data: [{ b64_json: b64 }] })).to.deep.equal({
      bytes: PNG,
      contentType: 'image/png',
    })
    const url = `data:image/png;base64,${b64}`
    const chat = { choices: [{ message: { images: [{ image_url: { url } }] } }] }
    expect(parsePortraitResponse('chat', chat)?.bytes).to.deep.equal(PNG)
  })

  it('refuses remote URLs, text-only replies, non-images and oversize images', () => {
    const chat = (url: string) => ({ choices: [{ message: { images: [{ image_url: { url } }] } }] })
    expect(parsePortraitResponse('chat', chat('https://example.com/a.png'))).to.equal(null)
    expect(parsePortraitResponse('chat', { choices: [{ message: { content: 'No' } }] })).to.equal(
      null
    )
    expect(parsePortraitResponse('edits', { data: [] })).to.equal(null)
    expect(parsePortraitResponse('edits', { data: [{ b64_json: 'aGVsbG8=' }] })).to.equal(null)
    const huge = Buffer.concat([PNG, Buffer.alloc(MAX_PORTRAIT_OUTPUT_BYTES)]).toString('base64')
    expect(parsePortraitResponse('edits', { data: [{ b64_json: huge }] })).to.equal(null)
  })
})

describe('astronaut portrait: generation', () => {
  const run = (
    fetchImpl: typeof fetch,
    options: Partial<Parameters<typeof generatePortrait>[0]> = {}
  ) => generatePortrait({ photo: JPEG, token: SECRET, fetchImpl, ...options })

  it('returns the first model’s image without calling the fallback', async () => {
    const { calls, fetchImpl } = stubFetch(imageResponse())
    const result = await run(fetchImpl)
    expect(result.ok && result.image.bytes).to.deep.equal(PNG)
    expect(calls.map((call) => call.body.model)).to.deep.equal([PORTRAIT_MODEL.id])
  })

  it('falls back once after an upstream error, a network error or a reply with no image', async () => {
    for (const reply of [json({}, 500), new Error('socket'), json({ data: [] })]) {
      const { calls, fetchImpl } = stubFetch(reply, imageResponse())
      const result = await run(fetchImpl)
      expect(result.ok).to.equal(true)
      expect(calls.map((call) => call.body.model)).to.deep.equal([
        PORTRAIT_MODEL.id,
        PORTRAIT_FALLBACK_MODEL.id,
      ])
    }
  })

  it('does not try a second model when the credentials or credits are refused', async () => {
    for (const status of [401, 402]) {
      const { calls, fetchImpl } = stubFetch(json({}, status), imageResponse())
      const result = await run(fetchImpl)
      expect(result.ok ? null : result.error).to.equal('unavailable')
      expect(calls).to.have.length(1)
    }
  })

  it('times out, aborts the upstream request, and moves on to the fallback', async () => {
    const { calls, fetchImpl } = stubFetch('hang', imageResponse())
    const result = await run(fetchImpl, { timeoutMs: 20, budgetMs: 5_000, minFallbackMs: 10 })
    expect(result.ok).to.equal(true)
    expect(result.attempts[0].outcome).to.equal('timeout')
    expect(calls[0].init.signal?.aborted).to.equal(true)
  })

  it('skips the fallback when too little time is left', async () => {
    const { calls, fetchImpl } = stubFetch('hang', imageResponse())
    const result = await run(fetchImpl, { timeoutMs: 30, budgetMs: 40, minFallbackMs: 30 })
    expect(result.ok ? null : result.error).to.equal('timeout')
    expect(calls).to.have.length(1)
  })

  it('also times out when the headers arrive but the body never does', async () => {
    const stalled = { ok: true, json: () => new Promise(() => {}) } as unknown as Response
    const { fetchImpl } = stubFetch(stalled)
    const result = await run(fetchImpl, { models: [PORTRAIT_MODEL], timeoutMs: 20 })
    expect(result.ok ? null : result.error).to.equal('timeout')
  })

  it('stops, with no fallback, when the visitor disconnects', async () => {
    const { calls, fetchImpl } = stubFetch('hang', imageResponse())
    const visitor = new AbortController()
    const pending = run(fetchImpl, { signal: visitor.signal })
    visitor.abort()
    const result = await pending
    expect(result.attempts.map((attempt) => attempt.outcome)).to.deep.equal(['cancelled'])
    expect(calls[0].init.signal?.aborted).to.equal(true)
    expect(calls).to.have.length(1)
  })

  it('never carries upstream text or the token out in a failure', async () => {
    const leak = json({ error: { message: `bad key ${SECRET}` } }, 500)
    const { fetchImpl } = stubFetch(leak, new Error(`connect failed with ${SECRET}`))
    const result = await run(fetchImpl)
    expect(result.ok).to.equal(false)
    expect(JSON.stringify(result)).to.not.include(SECRET)
    expect(JSON.stringify(result)).to.not.include('bad key')
  })

  it('reports each attempt in Server-Timing', () => {
    expect(
      portraitServerTiming([
        { model: 'a/one', ms: 1200, outcome: 'http-500' },
        { model: 'b/two', ms: 3400, outcome: 'ok' },
      ])
    ).to.equal('upstream;dur=1200;desc="a/one http-500", upstream;dur=3400;desc="b/two ok"')
  })
})

describe('astronaut portrait: preview model override', () => {
  it('is ignored in production and for models outside the allowlist', () => {
    expect(previewModelOverride('openai/gpt-image-2', 'production')).to.equal(undefined)
    expect(previewModelOverride('someone/else', 'preview')).to.equal(undefined)
    expect(previewModelOverride(undefined, 'preview')).to.equal(undefined)
  })

  it('runs only the requested model on a preview', () => {
    expect(previewModelOverride('openai/gpt-image-2', 'preview')).to.deep.equal([
      { id: 'openai/gpt-image-2', transport: 'edits' },
    ])
  })
})

describe('photo auto-crop', () => {
  it('takes the largest square, centred across and biased up', () => {
    expect(computeAutoSquareCrop({ width: 1000, height: 2000 })).to.deep.equal({
      x: 0,
      y: 350,
      size: 1000,
    })
    expect(computeAutoSquareCrop({ width: 1600, height: 900 })).to.deep.equal({
      x: 350,
      y: 0,
      size: 900,
    })
    expect(AUTO_CROP_OBJECT_POSITION).to.equal('50% 35%')
  })

  it('resizes around the centre and stays inside the image', () => {
    const image = { width: 1000, height: 800 }
    const crop = { x: 100, y: 100, size: 400 }
    expect(computeScaledSquareCrop(crop, 0.5, image)).to.deep.equal({ x: 200, y: 200, size: 200 })
    expect(computeScaledSquareCrop(crop, 10, image)).to.deep.equal({ x: 0, y: 0, size: 800 })
    expect(computeScaledSquareCrop(crop, 0.01, image, 100).size).to.equal(100)
  })
})
