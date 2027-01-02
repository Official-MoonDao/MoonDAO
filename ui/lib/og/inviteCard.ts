import { inviteOffer } from '@/lib/citizen/inviteOffer'
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from './preview'
import { escapeXml, wrapText } from './svg'

const FONT = 'Lato, sans-serif'
export const INVITE_PHOTO_SIZE = 360

/** 1200×630 link preview for a citizen's invite: their photo and the offer. */
export function renderInviteCardSvg(input: {
  name: string
  photoDataUri?: string
  backgroundDataUri?: string
}): string {
  const { name, photoDataUri, backgroundDataUri } = input
  const photoX = 80
  const photoY = (OG_IMAGE_HEIGHT - INVITE_PHOTO_SIZE) / 2
  const cx = photoX + INVITE_PHOTO_SIZE / 2
  const cy = OG_IMAGE_HEIGHT / 2
  const textX = photoDataUri ? 505 : 80

  const nameLines = wrapText(name, photoDataUri ? 21 : 34, 2)
  const { cardLines: offer, cta } = inviteOffer()
  const lineHeight = 70
  const textHeight = (nameLines.length + offer.length) * lineHeight
  // Centers the words and the button together.
  const firstLine = (OG_IMAGE_HEIGHT - textHeight - 104) / 2 + 54 + 14
  const line = (text: string, index: number, fill: string) =>
    `<text x="${textX}" y="${firstLine + index * lineHeight}" font-size="58" font-weight="700"
      fill="${fill}" font-family="${FONT}">${escapeXml(text)}</text>`
  const buttonY = firstLine + (nameLines.length + offer.length - 1) * lineHeight + 40

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}" viewBox="0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1533"/>
      <stop offset="100%" stop-color="#1a0b2e"/>
    </linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#010208" stop-opacity="0.35"/>
      <stop offset="45%" stop-color="#010208" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#010208" stop-opacity="0.3"/>
    </linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F9B95C"/>
      <stop offset="100%" stop-color="#425EEB"/>
    </linearGradient>
    <clipPath id="photo"><circle cx="${cx}" cy="${cy}" r="${INVITE_PHOTO_SIZE / 2}"/></clipPath>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  ${
    backgroundDataUri
      ? `<image href="${escapeXml(
          backgroundDataUri
        )}" width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
  <rect width="100%" height="100%" fill="url(#shade)"/>`
      : ''
  }
  ${
    photoDataUri
      ? `<circle cx="${cx}" cy="${cy}" r="${INVITE_PHOTO_SIZE / 2 + 9}" fill="url(#ring)"/>
  <image href="${escapeXml(
    photoDataUri
  )}" x="${photoX}" y="${photoY}" width="${INVITE_PHOTO_SIZE}" height="${INVITE_PHOTO_SIZE}" clip-path="url(#photo)"/>`
      : ''
  }
  ${nameLines.map((text, i) => line(text, i, '#F9B95C')).join('\n  ')}
  ${offer.map((text, i) => line(text, nameLines.length + i, '#ffffff')).join('\n  ')}
  <rect x="${textX}" y="${buttonY}" width="330" height="64" rx="32" fill="#ffffff"/>
  <text x="${textX + 165}" y="${buttonY + 41}" text-anchor="middle" font-size="26" font-weight="700"
    fill="#010208" font-family="${FONT}">${cta}</text>
</svg>`
}
