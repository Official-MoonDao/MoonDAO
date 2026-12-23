const GATEWAY_BASE_URL = 'https://ai-gateway.vercel.sh/v1'

export const PORTRAIT_UPSTREAM_TIMEOUT_MS = 30_000
/** Leaves room inside the route's 60 s `maxDuration` for auth and the response. */
export const PORTRAIT_TOTAL_BUDGET_MS = 48_000
/** A second attempt is not worth starting with less time than this. */
export const PORTRAIT_MIN_RETRY_MS = 10_000

export const MAX_PORTRAIT_INPUT_BYTES = 2 * 1024 * 1024
/** Vercel refuses a function response above 4.5 MB. */
export const MAX_PORTRAIT_OUTPUT_BYTES = 4_400_000

/**
 * Must be an image model that accepts a source photo on `/images/edits`. The
 * gateway answers 400 there for multimodal language models such as Gemini.
 * Chosen by comparing likeness on real photos. A failure retries this model:
 * FLUX Kontext and Seedream changed the face or hair, and no portrait is better
 * than one of somebody else.
 */
export const PORTRAIT_MODEL = 'spacexai/grok-imagine-image'

/** Worded as an edit, because asking for a new portrait in a painted style changes the face. */
export const ASTRONAUT_PORTRAIT_PROMPT = [
  'Edit this photo. Keep the person exactly as they are and change only their clothing and the background.',
  'The face must stay a photographic match to the original: same face shape, eyes, nose, mouth, teeth, skin tone, skin texture, wrinkles, freckles, facial hair, age and expression, at the same head angle.',
  'Keep the same hairstyle, hair length, hair colour and hairline. If they wear glasses, a head covering or jewellery, keep it unchanged.',
  'Do not beautify, slim, smooth, age, de-age or restyle the face, and do not paint over it.',
  'Clothing: a sleek white astronaut spacesuit with a low open collar ring below the chin. No helmet and no visor. The whole head stays uncovered and visible.',
  'Background: a surreal watercolor cosmos of swirling purple, blue, pink and green nebulae, with stars and ringed planets. Apply the painted style to the background only.',
  'Square head-and-shoulders framing with one person. No text, logos or watermarks.',
].join(' ')

type Env = Record<string, string | undefined>
type Headers = Record<string, string | string[] | undefined>

export function selectGatewayToken(env: Env, headers: Headers): string | null {
  const header = headers['x-vercel-oidc-token']
  const oidcHeader = Array.isArray(header) ? header[0] : header
  return (
    env.AI_GATEWAY_API_KEY?.trim() || oidcHeader?.trim() || env.VERCEL_OIDC_TOKEN?.trim() || null
  )
}

export function sniffImageType(
  bytes: Uint8Array
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...Array.from(bytes.subarray(start, end)))
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

export type PortraitErrorCode =
  | 'unavailable'
  | 'unsupported-type'
  | 'too-large'
  | 'invalid-image'
  | 'timeout'
  | 'failed'

export const PORTRAIT_ERROR_STATUS: Record<PortraitErrorCode, number> = {
  unavailable: 503,
  'unsupported-type': 415,
  'too-large': 413,
  'invalid-image': 400,
  timeout: 504,
  failed: 502,
}

export function validatePortraitHeaders(headers: Headers): PortraitErrorCode | null {
  const contentType = String(headers['content-type'] ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (contentType !== 'image/jpeg') return 'unsupported-type'
  if (Number(headers['content-length'] ?? 0) > MAX_PORTRAIT_INPUT_BYTES) return 'too-large'
  return null
}

export function validatePortraitPhoto(bytes: Uint8Array): PortraitErrorCode | null {
  if (bytes.byteLength > MAX_PORTRAIT_INPUT_BYTES) return 'too-large'
  return sniffImageType(bytes) === 'image/jpeg' ? null : 'invalid-image'
}

/**
 * Reads at most `maxBytes`, or returns null when the body is larger. The excess
 * is drained, not aborted: destroying the request would also drop the 413.
 */
export async function readBodyWithLimit(
  stream: AsyncIterable<Uint8Array>,
  maxBytes: number
): Promise<Buffer | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of stream) {
    size += chunk.byteLength
    if (size <= maxBytes) chunks.push(chunk)
  }
  return size <= maxBytes ? Buffer.concat(chunks) : null
}

export function buildPortraitRequest(
  model: string,
  photo: Buffer,
  token: string
): { url: string; init: RequestInit } {
  return {
    url: `${GATEWAY_BASE_URL}/images/edits`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: ASTRONAUT_PORTRAIT_PROMPT,
        images: [{ image_url: `data:image/jpeg;base64,${photo.toString('base64')}` }],
      }),
    },
  }
}

export type PortraitImage = { bytes: Buffer; contentType: string }

/** Accepts only inline image bytes. A URL in the response is never fetched. */
export function parsePortraitResponse(payload: any): PortraitImage | null {
  const encoded = payload?.data?.[0]?.b64_json
  if (typeof encoded !== 'string' || /^https?:/i.test(encoded)) return null

  const bytes = Buffer.from(encoded.replace(/^data:[^,]*,/, ''), 'base64')
  const contentType = sniffImageType(bytes)
  if (!contentType || bytes.byteLength > MAX_PORTRAIT_OUTPUT_BYTES) return null
  return { bytes, contentType }
}

export type PortraitAttempt = {
  model: string
  ms: number
  outcome: 'ok' | 'timeout' | 'network' | 'no-image' | 'cancelled' | `http-${number}`
}

export type PortraitResult =
  | { ok: true; image: PortraitImage; attempts: PortraitAttempt[] }
  | { ok: false; error: PortraitErrorCode; attempts: PortraitAttempt[] }

/** Bad credentials and an empty credit balance apply to every model on the gateway. */
const GATEWAY_WIDE_FAILURES = new Set<PortraitAttempt['outcome']>(['http-401', 'http-402'])

async function attemptPortrait(
  model: string,
  photo: Buffer,
  token: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal
): Promise<{ outcome: PortraitAttempt['outcome']; image?: PortraitImage }> {
  const controller = new AbortController()
  let onAbort = () => {}
  const stopped = new Promise<{ outcome: 'timeout' | 'cancelled' }>((resolve) => {
    onAbort = () => resolve({ outcome: 'cancelled' })
    signal?.addEventListener('abort', onAbort)
    if (signal?.aborted) onAbort()
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<{ outcome: 'timeout' }>((resolve) => {
    timer = setTimeout(() => resolve({ outcome: 'timeout' }), timeoutMs)
  })

  const request = async () => {
    const { url, init } = buildPortraitRequest(model, photo, token)
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal })
      if (!response.ok) return { outcome: `http-${response.status}` as const }
      const image = parsePortraitResponse(await response.json())
      return image ? { outcome: 'ok' as const, image } : { outcome: 'no-image' as const }
    } catch {
      return { outcome: 'network' as const }
    }
  }

  try {
    return await Promise.race([stopped, timedOut, request()])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
    controller.abort()
  }
}

export async function generatePortrait({
  photo,
  token,
  models = [PORTRAIT_MODEL, PORTRAIT_MODEL],
  fetchImpl = fetch,
  signal,
  timeoutMs = PORTRAIT_UPSTREAM_TIMEOUT_MS,
  budgetMs = PORTRAIT_TOTAL_BUDGET_MS,
  minRetryMs = PORTRAIT_MIN_RETRY_MS,
}: {
  photo: Buffer
  token: string
  models?: string[]
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  timeoutMs?: number
  budgetMs?: number
  minRetryMs?: number
}): Promise<PortraitResult> {
  const startedAt = Date.now()
  const attempts: PortraitAttempt[] = []

  for (const model of models) {
    const remainingMs = budgetMs - (Date.now() - startedAt)
    if (attempts.length > 0 && remainingMs < minRetryMs) break

    const attemptStartedAt = Date.now()
    const { outcome, image } = await attemptPortrait(
      model,
      photo,
      token,
      Math.min(timeoutMs, remainingMs),
      fetchImpl,
      signal
    )
    attempts.push({ model, ms: Date.now() - attemptStartedAt, outcome })

    if (image) return { ok: true, image, attempts }
    if (outcome === 'cancelled') break
    if (GATEWAY_WIDE_FAILURES.has(outcome)) return { ok: false, error: 'unavailable', attempts }
  }

  const last = attempts[attempts.length - 1]
  return { ok: false, error: last?.outcome === 'timeout' ? 'timeout' : 'failed', attempts }
}

export function portraitServerTiming(attempts: PortraitAttempt[]): string {
  return attempts
    .map(({ model, ms, outcome }) => `upstream;dur=${ms};desc="${model} ${outcome}"`)
    .join(', ')
}
