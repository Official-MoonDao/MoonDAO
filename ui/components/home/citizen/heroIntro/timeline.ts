// When things happen in the hero's opening, in seconds. Pure, so it can be tested.
export type IntroMode = 'full' | 'short'

export type Frame = {
  /** 0 to 1: the Earth turning from letters into paint. */
  earth: number
  /** 0 to 1: the earthlight front that turns the rest into paint. */
  reveal: number
  /** 0 to 1: how far first light has reached. */
  dawn: number
  /** 0 to 1: how far the sun has cleared the ridge. */
  rise: number
  /** Letters are still on screen. */
  glyphs: boolean
  done: boolean
}

export const REVEAL_START = 4.25
export const REVEAL_END = 6.5
export const FULL_END = 11.4
export const SHORT_END = 2.4

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from))
const inOutSine = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

export function frameAt(t: number, mode: IntroMode): Frame {
  if (mode === 'short') {
    return {
      earth: 1,
      reveal: 1,
      dawn: inOutSine(span(t, 0, 2.0)),
      rise: inOutSine(span(t, 0.3, SHORT_END)),
      glyphs: false,
      done: t >= SHORT_END,
    }
  }
  return {
    earth: inOutSine(span(t, 2.45, 3.4)),
    reveal: inOutSine(span(t, REVEAL_START, REVEAL_END)),
    dawn: inOutSine(span(t, 5.2, 10.8)),
    rise: inOutSine(span(t, 6.4, FULL_END)),
    glyphs: t < REVEAL_END + 0.2,
    done: t >= FULL_END,
  }
}

export type GlyphKind = 'earth' | 'ridge' | 'ground' | 'astronaut' | 'sky'

/**
 * When a letter leaves the swirl and when it lands. `x` is its place across the
 * picture, `near` how close to the viewer it is, `seed` a random 0 to 1.
 */
export function glyphTiming(
  kind: GlyphKind,
  x: number,
  near: number,
  seed: number
): [leave: number, arrive: number] {
  const leave = {
    earth: 0.55 + seed * 0.35,
    ridge: 1.1 + clamp01(x) * 0.95 + seed * 0.15,
    ground: 1.3 + clamp01(near) * 1.05 + seed * 0.35,
    astronaut: 2.3 + seed * 0.3,
    sky: 0.9 + seed * 1.6,
  }[kind]
  return [leave, leave + 0.98]
}
