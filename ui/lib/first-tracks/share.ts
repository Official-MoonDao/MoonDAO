/**
 * First Tracks share card and share plumbing (client-only).
 *
 * The image is the post: X suppresses links, so the card carries a 3D shot of
 * the player's tracks across the site, the score, verdict, site number, mode
 * and the URL printed on it. Challenge links, the clipboard and canvas helpers are
 * the same as Touchdown's and are shared unchanged.
 */
import { drawGameCard, stampCredit } from '@/lib/games/shareCard'
import {
  canvasToBlob,
  challengeQuery,
  cleanNickname,
  copyImage,
  parseChallenge,
  xIntentUrl,
  type Challenge,
  type ShareMethod,
} from '@/lib/touchdown/share'
import type { RunResult } from './scoring'
import { formatScore, isGoodOutcome, outcomeHeadline } from './verdicts'

export { canvasToBlob, challengeQuery, cleanNickname, copyImage, parseChallenge, xIntentUrl }
export type { Challenge, ShareMethod }

export const SHARE_PATH = '/rover'
export const SHARE_URL_LABEL = 'moondao.com/rover'
/** The game's name, as it appears on the card and the photo stamp. */
const GAME_TITLE = 'Lunar Rover'
const GAME_SUBTITLE = 'First Tracks'

const DARE = 'Driving on the Moon with signal delay is HARD. Can you do better? 🌕'

/** Prefilled post text: what happened, the numbers people quote, and the dare. */
export function shareText(result: RunResult, rank?: number): string {
  const pro = result.mode === 'pro' ? ' (PRO 🏅)' : ''
  const place = rank ? ` · #${rank} today 🏆` : ''
  const score = `${formatScore(result.score)} pts${pro}${place}`
  const m = result.metres.toFixed(0)
  let lines: string[]
  switch (result.outcome) {
    case 'fell':
      lines = ['🫣 I drove a Moon rover straight off the side of its lander.', score]
      break
    case 'parked':
      lines = ['🅿️ I landed a rover on the Moon and never drove it off the lander.', score]
      break
    case 'tipped':
      lines = [
        `🙃 I laid ${m} m of tracks on the Moon, then rolled the rover into a crater.`,
        score,
      ]
      break
    case 'stuck':
      lines = [`🕳️ I drove ${m} m on the Moon and buried the rover in soft regolith.`, score]
      break
    case 'flat':
      lines = [`🪫 I drove ${m} m on the Moon and ran the rover's battery flat.`, score]
      break
    case 'complete':
      lines = [
        `🛰️ ${m} m of tracks on the Moon and all 12 science jobs done, through the signal delay.`,
        score,
      ]
      break
    default:
      lines = result.firstTracks
        ? [
            `🛞 I laid ${m} m of first tracks on the Moon. The orbiter has the photo.`,
            `${score} · ${result.imaged} science ${result.imaged === 1 ? 'job' : 'jobs'}`,
          ]
        : ['📡 I lost signal before my rover made its first 10 m on the Moon.', score]
  }
  return [...lines, '', DARE].join('\n')
}

/**
 * Compose the 1200x675 share card over a frame of the finished drive (the 3D
 * pull-back shot, or a photo the player framed). The picture does the talking:
 * the card adds only the game's name, how the drive ended, the score and the URL.
 */
export function composeCard(args: {
  frame: HTMLCanvasElement
  result: RunResult
  nickname?: string
  /** Leaderboard rank, once the score is saved. */
  rank?: number
}): HTMLCanvasElement {
  const { result } = args
  const place = args.rank ? `#${args.rank} today` : ''
  return drawGameCard({
    frame: args.frame,
    title: GAME_TITLE,
    tagline: GAME_SUBTITLE,
    pro: result.mode === 'pro',
    headline: outcomeHeadline(result),
    tone: isGoodOutcome(result) ? 'good' : result.firstTracks ? 'warn' : 'bad',
    score: formatScore(result.score),
    detail: [cleanNickname(args.nickname), place].filter(Boolean).join(' · '),
    url: SHARE_URL_LABEL,
  })
}

/** Stamp a player photo with a small credit, bottom-right. Returns the same canvas. */
export function stampPhoto(photo: HTMLCanvasElement): HTMLCanvasElement {
  return stampCredit(photo, `${GAME_TITLE}: ${GAME_SUBTITLE}`, SHARE_URL_LABEL)
}

/**
 * Share the card. Must be called directly from a click or tap with the blob
 * already prepared, so the share sheet, popup and clipboard write all run
 * inside the user gesture. Touch: the system share sheet with the PNG. Desktop:
 * copy the PNG and open the X composer. Otherwise 'fallback': the caller shows
 * the image to save plus the X link.
 */
export async function shareCard(args: {
  blob: Blob | null
  text: string
  url: string
  preferSheet: boolean
}): Promise<ShareMethod | 'cancelled'> {
  const { blob, text, url, preferSheet } = args
  if (blob && preferSheet && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], 'lunar-rover.png', { type: 'image/png' })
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
  if (!blob) window.open(xIntentUrl(text, url), '_blank', 'noopener')
  return 'fallback'
}
