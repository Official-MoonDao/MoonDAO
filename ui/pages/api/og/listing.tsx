import { NextApiRequest, NextApiResponse } from 'next'
import { loadOgMedia } from '@/lib/og/media'
import { parseListingOgParams } from '@/lib/og/preview'
import { rasterizeOgSvg } from '@/lib/og/rasterize'
import { renderOgSvg } from '@/lib/og/svg'

/** Matches the media box `renderOgSvg` draws the image into. */
const MEDIA_WIDTH = 344
const MEDIA_HEIGHT = 360

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).end('Method not allowed')
  }

  const fields = parseListingOgParams(new URL(req.url || '/', 'http://localhost').searchParams)
  const mediaDataUri = await loadOgMedia(fields.image, MEDIA_WIDTH, MEDIA_HEIGHT)
  const svg = renderOgSvg({
    eyebrow: 'MoonDAO  ·  Marketplace',
    title: fields.title,
    subtitle: fields.team,
    chips: [fields.price].filter((chip): chip is string => Boolean(chip)),
    footer: 'moondao.com/marketplace',
    mediaDataUri,
  })

  const { png, cacheControl } = await rasterizeOgSvg(svg)
  res.setHeader('Content-Type', 'image/png')
  res.setHeader('Cache-Control', cacheControl)
  res.setHeader('Content-Length', String(png.length))
  res.end(png)
}
