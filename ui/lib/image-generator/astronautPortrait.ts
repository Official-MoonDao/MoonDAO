const GATEWAY_BASE_URL = 'https://ai-gateway.vercel.sh/v1'

export const PORTRAIT_UPSTREAM_TIMEOUT_MS = 30_000
/** Leaves room inside the route's 60 s `maxDuration` for auth and the response. */
export const PORTRAIT_TOTAL_BUDGET_MS = 48_000
/** A second model is not worth starting with less time than this. */
export const PORTRAIT_MIN_FALLBACK_MS = 10_000

export const MAX_PORTRAIT_INPUT_BYTES = 2 * 1024 * 1024
/** Vercel refuses a function response above 4.5 MB. */
export const MAX_PORTRAIT_OUTPUT_BYTES = 4_400_000

export type PortraitModel = {
  id: string
  /** `edits` is the Images API. `chat` is how multimodal Gemini models return images. */
  transport: 'edits' | 'chat'
}

export const PORTRAIT_MODEL: PortraitModel = {
  id: 'google/gemini-3.1-flash-image',
  transport: 'edits',
}

export const PORTRAIT_FALLBACK_MODEL: PortraitModel = {
  id: 'bfl/flux-kontext-pro',
  transport: 'edits',
}

export const ASTRONAUT_PORTRAIT_PROMPT = [
  'Create a 1:1 head-and-shoulders astronaut portrait of the exact person in the reference photo,',
  'preserving their true facial identity, facial proportions, eye color, skin tone, and exact hairstyle length and texture.',
  'Tightly cropped at the upper chest so the face and shoulders fill the frame (no lower torso, only one person).',
  'Warm, friendly, natural relaxed expression with evenly well-lit face and flattering soft cinematic key lighting.',
  'Dress the person in a sleek white astronaut spacesuit with a high collar and detailed fabric covering the chest and shoulders,',
  'with no helmet, no visor, no headgear, and no sunglasses.',
  "Render in the painterly style of Jodorowsky's Dune with a surreal watercolor psychedelic cosmic background:",
  'vibrant swirling nebulae in deep purples, blues, pinks, and greens, glowing stars, and ringed planets blending softly around the portrait edges.',
  'No text, no watermarks, no signatures, no logos.',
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
  model: PortraitModel,
  photo: Buffer,
  token: string
): { url: string; init: RequestInit } {
  const dataUrl = `data:image/jpeg;base64,${photo.toString('base64')}`
  const body =
    model.transport === 'chat'
      ? {
          model: model.id,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: ASTRONAUT_PORTRAIT_PROMPT },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          modalities: ['text', 'image'],
          stream: false,
        }
      : {
          model: model.id,
          prompt: ASTRONAUT_PORTRAIT_PROMPT,
          images: [{ image_url: dataUrl }],
        }

  return {
    url: `${GATEWAY_BASE_URL}/${model.transport === 'chat' ? 'chat/completions' : 'images/edits'}`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  }
}

export type PortraitImage = { bytes: Buffer; contentType: string }

/** Accepts only inline image bytes. A URL in the response is never fetched. */
export function parsePortraitResponse(
  transport: PortraitModel['transport'],
  payload: any
): PortraitImage | null {
  const encoded =
    transport === 'chat'
      ? payload?.choices?.[0]?.message?.images?.[0]?.image_url?.url
      : payload?.data?.[0]?.b64_json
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
  model: PortraitModel,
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
      const image = parsePortraitResponse(model.transport, await response.json())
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
  models = [PORTRAIT_MODEL, PORTRAIT_FALLBACK_MODEL],
  fetchImpl = fetch,
  signal,
  timeoutMs = PORTRAIT_UPSTREAM_TIMEOUT_MS,
  budgetMs = PORTRAIT_TOTAL_BUDGET_MS,
  minFallbackMs = PORTRAIT_MIN_FALLBACK_MS,
}: {
  photo: Buffer
  token: string
  models?: PortraitModel[]
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  timeoutMs?: number
  budgetMs?: number
  minFallbackMs?: number
}): Promise<PortraitResult> {
  const startedAt = Date.now()
  const attempts: PortraitAttempt[] = []

  for (const model of models) {
    const remainingMs = budgetMs - (Date.now() - startedAt)
    if (attempts.length > 0 && remainingMs < minFallbackMs) break

    const attemptStartedAt = Date.now()
    const { outcome, image } = await attemptPortrait(
      model,
      photo,
      token,
      Math.min(timeoutMs, remainingMs),
      fetchImpl,
      signal
    )
    attempts.push({ model: model.id, ms: Date.now() - attemptStartedAt, outcome })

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
