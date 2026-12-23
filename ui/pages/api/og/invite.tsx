import { readFileSync } from 'fs'
import { NextApiRequest, NextApiResponse } from 'next'
import { join } from 'path'
import sharp from 'sharp'
import { readInviter } from '@/lib/citizen/inviter'
import { INVITE_PHOTO_SIZE, renderInviteCardSvg } from '@/lib/og/inviteCard'
import { loadOgMedia } from '@/lib/og/media'
import { extractIpfsCid, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/lib/og/preview'
import { rasterizeOgSvg } from '@/lib/og/rasterize'

let background: Promise<string | undefined> | undefined

function loadBackground(): Promise<string | undefined> {
  background ??= sharp(readFileSync(join(process.cwd(), 'public/assets/NetworkHero.webp')))
    .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, { fit: 'cover' })
    .jpeg({ quality: 80 })
    .toBuffer()
    .then((jpeg) => `data:image/jpeg;base64,${jpeg.toString('base64')}`)
  return background
}

/**
 * Link preview for `/invite/<citizen>`. It takes only an id and looks the
 * person up, so nobody can make a card that puts words in someone's mouth.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end('Method not allowed')

  const id = typeof req.query.id === 'string' && /^\d{1,9}$/.test(req.query.id) ? req.query.id : ''
  const inviter = id
    ? await readInviter({ id: Number(id) }).catch((err) => {
        console.error('[og/invite] citizen lookup failed:', err)
        return null
      })
    : null
  if (!inviter) {
    res.setHeader('Cache-Control', 'no-store')
    return res.redirect(302, '/metadata-image.png')
  }

  const [photoDataUri, backgroundDataUri] = await Promise.all([
    loadOgMedia(extractIpfsCid(inviter.image), INVITE_PHOTO_SIZE, INVITE_PHOTO_SIZE),
    Promise.resolve()
      .then(loadBackground)
      .catch(() => undefined),
  ])
  const { png, usedFallback, cacheControl } = await rasterizeOgSvg(
    renderInviteCardSvg({ name: inviter.name, photoDataUri, backgroundDataUri })
  )
  // Without the photo this may be a slow gateway, so do not keep that card.
  const incomplete = usedFallback || (!!inviter.image && !photoDataUri)
  // JPEG, because WhatsApp drops previews much over 300 KB and the PNG is 1 MB.
  const jpeg = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer()
  res.setHeader('Content-Type', 'image/jpeg')
  res.setHeader('Cache-Control', incomplete ? 'public, no-transform, max-age=60' : cacheControl)
  res.setHeader('Content-Length', String(jpeg.length))
  res.end(jpeg)
}
