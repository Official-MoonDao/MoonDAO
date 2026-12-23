import { IPFS_GATEWAY } from 'const/config'
import { MAX_UPLOAD_BYTES } from '@/lib/utils/images'
import { rasterizeListingThumb } from './rasterize'

/** Must not undercut the upload cap, or images we accepted render as an empty box. */
const MAX_MEDIA_BYTES = MAX_UPLOAD_BYTES
/** Room for a full-resolution phone photo while still rejecting decompression bombs. */
const MAX_MEDIA_PIXELS = 64_000_000
/** Raster only — an SVG source would let a pinned file pull in more markup at rasterize time. */
const ALLOWED_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']

async function readCapped(body: Response['body'], maxBytes: number): Promise<Buffer | undefined> {
  const reader = body?.getReader()
  if (!reader) return undefined
  const chunks: Buffer[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done || !value) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      return undefined
    }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

/** A pinned image as a PNG data URI cropped to size, or undefined if unusable. */
export async function loadOgMedia(
  cid: string | undefined,
  width: number,
  height: number
): Promise<string | undefined> {
  if (!cid) return undefined
  // A small copy. Full-size photos often take longer than crawlers wait.
  const url = `${IPFS_GATEWAY}${cid}?img-width=${width * 2}&img-height=${
    height * 2
  }&img-fit=cover&img-format=jpeg`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'follow' })
    const contentType = (response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase()
    if (!response.ok || !ALLOWED_MEDIA_TYPES.includes(contentType)) return undefined
    const declaredLength = Number(response.headers.get('content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > MAX_MEDIA_BYTES) return undefined
    const buffer = await readCapped(response.body, MAX_MEDIA_BYTES)
    if (!buffer?.length) return undefined
    const media = await rasterizeListingThumb(buffer, width, height, MAX_MEDIA_PIXELS)
    return `data:image/png;base64,${media.toString('base64')}`
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}
