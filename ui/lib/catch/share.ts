/**
 * Starship Catch share card and share plumbing (client-only).
 *
 * The image is the post: X suppresses links, so the card carries the end shot,
 * score, verdict and the URL printed on it. Challenge links, the clipboard and
 * canvas helpers are the same as Touchdown's and are shared unchanged.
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
import type { FlightResult } from './scoring'
import { bragLine, formatScore, outcomeHeadline, worstDamage } from './verdicts'

export { canvasToBlob, challengeQuery, cleanNickname, copyImage, parseChallenge, xIntentUrl }
export type { Challenge, ShareMethod }

export const SHARE_PATH = '/starship'
export const SHARE_URL_LABEL = 'moondao.com/starship'

const DARE = 'Catching Starship is HARD. See if you can do it? 🚀'

const DAMAGE_POST: Record<string, string> = {
  tankfarm: '🔥 I missed the catch and landed a Starship on the tank farm.',
  booster: '💥 I missed the catch and hit the booster next door. Two for one.',
  tower2: '💥 I flew a Starship into the wrong tower.',
  tower: '💥 I flew a Starship straight into the launch tower.',
  hopper: '😭 I crashed a Starship into the old hopper. The hopper!',
  mount: '💥 Missed the arms. Found the launch mount.',
  mount2: '💥 Missed the arms. Found the other launch pad.',
  arms: '😬 I landed a Starship ON the catch arms instead of in them.',
  plant: '💥 I parked a Starship in the ground equipment.',
  highway: '🚧 I closed Highway 4 with a Starship.',
}

/** Prefilled post text: what happened, the numbers people quote, and the dare. */
export function shareText(result: FlightResult, rank?: number): string {
  const pro = result.mode === 'pro' ? ' (PRO 🏅)' : ''
  const place = rank ? ` · #${rank} today 🏆` : ''
  const score = `${formatScore(result.score)} pts${pro}${place}`
  let lines: string[]
  switch (result.outcome) {
    case 'caught':
      lines = result.hard
        ? ['😅 Caught a Starship... by its flaps. It counts.', score]
        : [
            '🥢 I caught a Starship out of the sky with the tower arms.',
            `${score} · ${result.closingSpeed.toFixed(1)} m/s onto the arms`,
          ]
      break
    case 'splashdown':
      lines = ['🌊 Soft landing! In the Gulf. I never made it to the tower.', score]
      break
    case 'ditched':
      lines = ['🫠 Landed a Starship gently on the ground. It has no legs. It fell over.', score]
      break
    case 'lost':
      lines = ['🛰️ I lost an entire Starship. 😭', `${formatScore(result.score)} pts${pro}`]
      break
    default: {
      const worst = worstDamage(result)
      lines = [
        worst ? DAMAGE_POST[worst] : '💥 RUD. I just turned a Starship into a very large fireball.',
        `${score}${result.damage.length > 1 ? ` · ${result.damage.length} structures hit` : ''}`,
      ]
    }
  }
  // The very best and the very worst flights get a tag; a middling crash sometimes apologizes.
  const max = result.mode === 'pro' ? 1375 : 1100
  if (result.outcome === 'caught' && !result.hard && result.score >= max * 0.86)
    lines.push('@elonmusk would be proud.')
  else if (result.score <= -500) lines.push('@elonmusk is NOT happy.')
  else if (
    result.outcome === 'crashed' &&
    result.damage.length > 0 &&
    Math.abs(result.score) % 3 === 0
  )
    lines.push('Sorry, @SpaceX.')
  else if (result.outcome === 'crashed' || result.outcome === 'ditched')
    lines.push('Excitement guaranteed.')
  return [...lines, '', DARE].join('\n')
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
    title: 'Starship Catch',
    pro: result.mode === 'pro',
    headline: outcomeHeadline(result),
    tone: result.outcome === 'caught' ? (result.hard ? 'warn' : 'good') : 'bad',
    score: formatScore(result.score),
    verdict: args.verdict,
    detail: [cleanNickname(args.nickname), place, bragLine(result)].filter(Boolean).join(' · '),
    url: SHARE_URL_LABEL,
  })
}

/** Stamp a player photo with a small credit, bottom-right. Returns the same canvas. */
export function stampPhoto(photo: HTMLCanvasElement): HTMLCanvasElement {
  return stampCredit(photo, 'Starship Catch', SHARE_URL_LABEL)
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
    const file = new File([blob], 'catch.png', { type: 'image/png' })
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
