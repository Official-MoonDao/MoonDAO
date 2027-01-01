/**
 * Touchdown share card + share plumbing (client-only).
 *
 * The image is the post: X suppresses links, so the card carries the end shot,
 * score, verdict, mission number and the URL printed on it.
 */
import { drawGameCard, stampCredit } from '@/lib/games/shareCard'
import type { ModeId } from './modes'
import type { FlightResult } from './scoring'
import { bragLine, formatScore, outcomeHeadline } from './verdicts'

export const SHARE_PATH = '/touchdown'
export const SHARE_URL_LABEL = 'moondao.com/touchdown'

export type Challenge = { mission: number; score: number; mode: ModeId; nickname?: string }

/** Nickname as it may appear in a URL or on a card: short, plain characters. */
export function cleanNickname(raw: string | undefined | null): string {
  return (raw ?? '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 16)
}

export function challengeQuery(c: Challenge): string {
  const q = new URLSearchParams()
  q.set('m', String(c.mission))
  q.set('s', String(Math.max(0, Math.round(c.score))))
  if (c.mode === 'pro') q.set('p', '1')
  const nick = cleanNickname(c.nickname)
  if (nick) q.set('n', nick)
  return q.toString()
}

export function parseChallenge(
  query: Record<string, string | string[] | undefined>
): Challenge | null {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const mission = Number(one(query.m))
  const score = Number(one(query.s))
  if (!Number.isInteger(mission) || mission < 1 || mission > 100000) return null
  if (!Number.isFinite(score) || score < 0 || score > 2000) return null
  return {
    mission,
    score: Math.round(score),
    mode: one(query.p) === '1' ? 'pro' : 'easy',
    nickname: cleanNickname(one(query.n)) || undefined,
  }
}

/**
 * Prefilled post text. The image carries the picture; this carries the tone:
 * an emoji for what happened, the numbers people quote, and a dare.
 */
export function shareText(result: FlightResult, rank?: number): string {
  const pro = result.mode === 'pro' ? ' (PRO 🏅)' : ''
  const place = rank ? ` · #${rank} today 🏆` : ''
  const score = `${formatScore(result.score)} pts${pro}${place}`
  const dare = 'Can you do better? Play Touchdown 🚀'
  let lines: string[]
  if (result.baseDamage > 0) {
    const n = result.baseDamage
    return [
      `🏚️ I flew into Moon Base Zero and hit ${n} ${n === 1 ? 'building' : 'buildings'}. 😬`,
      `${score}. They are not happy.`,
      '',
      dare,
    ].join('\n')
  }
  switch (result.outcome) {
    case 'crashed':
      lines = [
        '💥 I just made a brand new crater on the Moon.',
        `${result.touchdownSpeed.toFixed(0)} m/s straight into the regolith 😭${pro}`,
      ]
      break
    case 'lost':
      lines = ['🛰️ I missed the Moon. The whole Moon. 😭', `0 pts${pro}`]
      break
    case 'inverted':
      lines = ['🙃 Landed on the Moon. Upside down.', score]
      break
    case 'tipped':
      lines = ['😬 Landed on the Moon... sideways. Real landers do it too.', score]
      break
    case 'hard':
      lines = result.damaged
        ? ['🛠️ It is upright! Nobody ask about the landing gear.', `${score} · ${bragLine(result)}`]
        : ['😅 Hard landing, but it is upright on the Moon.', `${score} · ${bragLine(result)}`]
      break
    default:
      lines = result.bullseye
        ? ['🎯 BULLSEYE. Landed on the Moon, dead on target.', `${score} · ${bragLine(result)}`]
        : ['🌕 Touchdown! Upright on the Moon.', `${score} · ${bragLine(result)}`]
  }
  return [...lines, '', dare].join('\n')
}

/** Compose the 1200×675 share card over a captured end-shot frame. */
export function composeCard(args: {
  frame: HTMLCanvasElement
  result: FlightResult
  verdict: string
  nickname?: string
  /** Leaderboard rank, once the score is saved. */
  rank?: number
}): HTMLCanvasElement {
  const { result } = args
  const place = args.rank ? `#${args.rank} today` : ''
  return drawGameCard({
    frame: args.frame,
    title: 'Touchdown',
    tagline: 'Land at Moon Base Zero',
    pro: result.mode === 'pro',
    headline: outcomeHeadline(result),
    tone: result.outcome === 'landed' || result.outcome === 'hard' ? 'good' : 'bad',
    score: formatScore(result.score),
    verdict: args.verdict,
    detail: [cleanNickname(args.nickname), place, bragLine(result)].filter(Boolean).join(' · '),
    url: SHARE_URL_LABEL,
  })
}

/** Stamp a player photo with a small credit, bottom-right. Returns the same canvas. */
export function stampPhoto(photo: HTMLCanvasElement): HTMLCanvasElement {
  return stampCredit(photo, 'Touchdown', SHARE_URL_LABEL)
}

/**
 * Copy a PNG to the clipboard. Accepts a promise so the write can be started
 * synchronously inside a tap or click (Safari requires that).
 */
export async function copyImage(blob: Blob | null | Promise<Blob | null>): Promise<boolean> {
  if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
  try {
    const data =
      blob instanceof Promise
        ? blob.then((b) => {
            if (!b) throw new Error('no image')
            return b
          })
        : blob
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': data })])
    return true
  } catch {
    return false
  }
}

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

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

export type ShareMethod = 'sheet' | 'clipboard' | 'fallback'

export function xIntentUrl(text: string, url: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`
}

/**
 * Share the card. Must be called directly from a click/tap handler with the
 * blob already prepared, so the share sheet / popup / clipboard write all run
 * inside the user gesture.
 *
 * - Touch devices: system share sheet with the PNG attached.
 * - Desktop: copy the PNG to the clipboard and open the X composer.
 * - Otherwise: 'fallback' — the caller shows the image to save plus the X link.
 */
export async function shareCard(args: {
  blob: Blob | null
  text: string
  url: string
  preferSheet: boolean
}): Promise<ShareMethod | 'cancelled'> {
  const { blob, text, url, preferSheet } = args
  if (blob && preferSheet && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], 'touchdown.png', { type: 'image/png' })
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${text} ${url}` })
        return 'sheet'
      } catch (err: any) {
        if (err?.name === 'AbortError') return 'cancelled'
      }
    }
  }
  if (blob && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    // Start the clipboard write while this page still has focus, THEN open the
    // composer (both inside the click; a popup opened after an await is
    // blocked, and a write started after the new tab takes focus is refused).
    let write: Promise<void>
    try {
      write = navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      write = Promise.reject(new Error('clipboard unavailable'))
    }
    window.open(xIntentUrl(text, url), '_blank', 'noopener')
    try {
      await write
      return 'clipboard'
    } catch {
      return 'fallback'
    }
  }
  // No image to attach (it failed to render): still open the composer with the text.
  if (!blob) window.open(xIntentUrl(text, url), '_blank', 'noopener')
  return 'fallback'
}
