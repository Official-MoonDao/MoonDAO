/**
 * The share image and the photo stamp the three games draw (client-only). Each
 * game passes its own words and picture. Call `gameFontsReady` first, or the
 * text is drawn in whatever font the browser has.
 */
import { BAD, GOOD, HEADING_FONT, INK, MUTED, PRINT_INK, SUN, TEXT_FONT } from './cardText'

export const CARD_W = 1200
export const CARD_H = 675

export type GameCard = {
  frame: HTMLCanvasElement
  title: string
  tagline?: string
  pro: boolean
  headline: string
  tone: 'good' | 'warn' | 'bad'
  score: string
  /** The one-line verdict beside the score. Without it the score sits lower and the picture gets the room. */
  verdict?: string
  /** Who played and the numbers they quote. */
  detail: string
  url: string
}

const TONE = { good: GOOD, warn: SUN, bad: BAD }

function wrap(g: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (g.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines.slice(0, maxLines)
}

/** `ctx.roundRect` for browsers that don't have it yet. */
function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** A 1200×675 card over a frame of the finished run. */
export function drawGameCard(card: GameCard): HTMLCanvasElement {
  const { frame, verdict } = card
  const c = document.createElement('canvas')
  c.width = CARD_W
  c.height = CARD_H
  const g = c.getContext('2d')!

  const scale = Math.max(CARD_W / frame.width, CARD_H / frame.height)
  const w = frame.width * scale
  const h = frame.height * scale
  g.fillStyle = '#03040a'
  g.fillRect(0, 0, CARD_W, CARD_H)
  g.drawImage(frame, (CARD_W - w) / 2, (CARD_H - h) / 2, w, h)

  // Night blue behind the words, clear over the picture.
  const topH = 180
  const bottomH = verdict ? 310 : 270
  const top = g.createLinearGradient(0, 0, 0, topH)
  top.addColorStop(0, 'rgba(7,11,52,0.85)')
  top.addColorStop(1, 'rgba(7,11,52,0)')
  g.fillStyle = top
  g.fillRect(0, 0, CARD_W, topH)
  const bottom = g.createLinearGradient(0, CARD_H - bottomH, 0, CARD_H)
  bottom.addColorStop(0, 'rgba(7,11,52,0)')
  bottom.addColorStop(0.5, 'rgba(7,11,52,0.8)')
  bottom.addColorStop(1, 'rgba(7,11,52,0.96)')
  g.fillStyle = bottom
  g.fillRect(0, CARD_H - bottomH, CARD_W, bottomH)

  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  g.fillStyle = INK
  g.font = `600 40px ${HEADING_FONT}`
  g.fillText(card.title, 48, 74)
  let x = 48 + g.measureText(card.title).width + 18
  if (card.tagline) {
    g.font = `500 26px ${TEXT_FONT}`
    g.fillStyle = MUTED
    g.fillText(card.tagline, x, 73)
    x += g.measureText(card.tagline).width + 20
  }
  if (card.pro) {
    // Beside the title: in Touchdown the top right corner belongs to the Earth.
    g.fillStyle = SUN
    roundRect(g, x, 41, 78, 44, 10)
    g.fill()
    g.fillStyle = PRINT_INK
    g.font = `600 27px ${TEXT_FONT}`
    g.textAlign = 'center'
    g.fillText('Pro', x + 39, 72)
    g.textAlign = 'left'
  }

  const base = verdict ? CARD_H - 100 : CARD_H - 46
  g.font = `600 32px ${HEADING_FONT}`
  g.fillStyle = TONE[card.tone]
  g.fillText(card.headline, 48, base - 100)
  g.font = `600 108px ${HEADING_FONT}`
  g.fillStyle = INK
  g.fillText(card.score, 44, base)
  const scoreEnd = 44 + g.measureText(card.score).width + 14
  g.font = `500 28px ${TEXT_FONT}`
  g.fillStyle = MUTED
  g.fillText('points', scoreEnd, base - 2)

  if (verdict) {
    const textX = Math.max(400, scoreEnd + g.measureText('points').width + 44)
    g.font = `600 32px ${TEXT_FONT}`
    g.fillStyle = INK
    const lines = wrap(g, verdict, CARD_W - textX - 48, 3)
    lines.forEach((line, i) => g.fillText(line, textX, base - 10 - (lines.length - 1 - i) * 40))
  }

  // Beside the address with a verdict above them; over it without one.
  g.textAlign = 'right'
  g.font = `600 26px ${TEXT_FONT}`
  g.fillStyle = INK
  g.fillText(card.url, CARD_W - 48, CARD_H - 44)
  const urlW = g.measureText(card.url).width
  g.font = `500 24px ${TEXT_FONT}`
  g.fillStyle = MUTED
  if (verdict) {
    g.textAlign = 'left'
    g.fillText(card.detail, 48, CARD_H - 44, CARD_W - 96 - urlW - 32)
  } else if (card.detail) g.fillText(card.detail, CARD_W - 48, CARD_H - 84)
  g.textAlign = 'left'
  return c
}

/** Put a small credit on a player's photo, bottom right. Returns the same canvas. */
export function stampCredit(photo: HTMLCanvasElement, title: string, url: string) {
  const g = photo.getContext('2d')
  if (!g) return photo
  const s = Math.max(photo.width, photo.height) / 1600
  g.textBaseline = 'alphabetic'
  g.textAlign = 'right'
  g.shadowColor = 'rgba(3,4,10,0.85)'
  g.shadowBlur = 8 * s
  g.fillStyle = INK
  g.font = `600 ${Math.round(30 * s)}px ${HEADING_FONT}`
  g.fillText(title, photo.width - 28 * s, photo.height - 58 * s)
  g.font = `600 ${Math.round(23 * s)}px ${TEXT_FONT}`
  g.fillText(url, photo.width - 28 * s, photo.height - 26 * s)
  g.shadowBlur = 0
  g.textAlign = 'left'
  return photo
}
