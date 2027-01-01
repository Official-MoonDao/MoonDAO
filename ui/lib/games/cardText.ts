/**
 * Type and color for what the games draw on a canvas: share images, photos and
 * the tags in the scene. A canvas can't read the site's CSS variables, and it
 * draws in a fallback font when the real one hasn't loaded yet.
 */

export const HEADING_FONT = '"Bricolage Grotesque", system-ui, sans-serif'
export const TEXT_FONT = '"Instrument Sans", system-ui, sans-serif'

/** The matching tokens in styles/globals.css. */
export const INK = '#ffffff'
export const MUTED = 'rgba(255,255,255,0.84)'
export const SUN = '#ffce5c'
export const GOOD = '#9be7b0'
export const BAD = '#ffb086'
export const PRINT_INK = '#101457'

/**
 * Resolves once both fonts are ready, or after `limitMs`, whichever is first.
 * Never rejects: a picture in the wrong font beats no picture.
 */
export async function gameFontsReady(limitMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, limitMs)
  })
  const fonts = Promise.all([
    document.fonts.load(`600 34px ${HEADING_FONT}`),
    document.fonts.load(`600 24px ${TEXT_FONT}`),
  ]).then(
    () => undefined,
    () => undefined
  )
  await Promise.race([fonts, limit])
  clearTimeout(timer)
}
