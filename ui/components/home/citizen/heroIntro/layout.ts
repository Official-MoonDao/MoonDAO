import { glyphTiming, type GlyphKind } from './timeline'
import { CODE, fillRing, PROPOSALS, reader, SLOGAN, TEXTS } from './words'

/** Every character the glyph atlas holds: the ones in the words, and the ones drawn with. */
export const CHARSET = Array.from(
  new Set([...SLOGAN, ...CODE, ...PROPOSALS, ...TEXTS, '·.+*=~-_/\\()'].join(''))
).filter((c) => c !== ' ')

/** What each ring round the Earth says, from the inside out; the first is the gold one. */
const RINGS = [SLOGAN, CODE, PROPOSALS, TEXTS, PROPOSALS, CODE, TEXTS]
/** What the rows of the ground say, in turn from the horizon down. */
const ROWS = [PROPOSALS, CODE, TEXTS]

export type Box = { x: number; y: number; w: number; h: number }

/** Where CSS `object-fit: cover` puts a picture, given `object-position` as fractions. */
export function coverBox(
  view: { w: number; h: number },
  image: { w: number; h: number },
  position: { x: number; y: number }
): Box {
  const scale = Math.max(view.w / image.w, view.h / image.h)
  const w = image.w * scale
  const h = image.h * scale
  return { x: (view.w - w) * position.x, y: (view.h - h) * position.y, w, h }
}

export function parsePosition(value: string): { x: number; y: number } {
  const [x, y] = value.split(/\s+/).map((part) => parseFloat(part) / 100)
  return { x: Number.isFinite(x) ? x : 0.5, y: Number.isFinite(y) ? y : 0.5 }
}

/** The layers shrunk onto the canvas, one pixel for every `unit` of it, as RGBA. */
export type Samples = {
  unit: number
  cols: number
  rows: number
  /** The finished picture. */
  poster: Uint8ClampedArray
  /** R depth, G light order, B ground. */
  maps: Uint8ClampedArray
  /** R astronaut, G the tone to write in, B the margin around the astronaut. */
  figure: Uint8ClampedArray
}

export type LayoutOptions = {
  samples: Samples
  /** Canvas pixels. */
  size: { w: number; h: number }
  /** Line height at the horizon and above, and at the foot of the picture. */
  line: { far: number; near: number }
  /** How much to brighten the letters; 1 leaves them as drawn. */
  strength?: number
  /** The picture in canvas pixels. */
  box: Box
  imageAspect: number
  /** Earth's centre and radius as fractions of the picture (radius of its height). */
  earth: { x: number; y: number; r: number }
  /** Where the sun comes up, on the ridge. */
  sun: { x: number; y: number }
  random: () => number
}

/**
 * Per letter: x, y, size, kind | r, g, b, a | leave, arrive, distance from Earth,
 * glyph | orbit radius, place round it, turns a second, glyph while orbiting.
 */
export const FLOATS_PER_GLYPH = 16

export const KINDS: Record<GlyphKind, number> = {
  earth: 0,
  ridge: 1,
  ground: 2,
  astronaut: 3,
  sky: 4,
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Lays the words out over the picture. The ground is set in perspective, small
 * at the horizon and large underfoot; the astronaut is set on his own fine grid.
 */
export function buildGlyphs(options: LayoutOptions): { data: Float32Array; count: number } {
  const { samples, size, line, strength = 1, box, imageAspect, earth, sun, random } = options
  const { unit, cols, rows, poster, maps, figure } = samples
  const index = new Map(CHARSET.map((c, i) => [c, i]))
  const at = (buf: Uint8ClampedArray, x: number, y: number, channel: number) => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(x / unit)))
    const r = Math.min(rows - 1, Math.max(0, Math.floor(y / unit)))
    return buf[(r * cols + c) * 4 + channel] / 255
  }
  const out: number[] = []
  // The Earth is written with what people wrote, the ground with a row of each kind
  // in turn, and the suit with the code.
  const onEarth = reader(TEXTS)
  const onGround = ROWS.map(reader)
  const onSuit = reader(CODE)

  const push = (
    kind: GlyphKind,
    px: number,
    py: number,
    height: number,
    char: string,
    r: number,
    g: number,
    b: number,
    alpha: number
  ) => {
    const glyph = index.get(char)
    if (glyph === undefined || alpha <= 0.03) return
    const u = (px - box.x) / box.w
    const [leave, arrive] = glyphTiming(kind, u, at(maps, px, py, 0), random())
    const toEarth = Math.hypot((u - earth.x) * imageAspect, (py - box.y) / box.h - earth.y)
    out.push(px, py, height * 1.42, KINDS[kind])
    out.push(Math.min(1, r), Math.min(1, g), Math.min(1, b), Math.min(1, alpha * strength))
    out.push(leave, arrive, toEarth, glyph)
    out.push(0, 0, 0, 0)
  }

  // ---- sky, Earth, ridge and ground, row by row ----
  const horizon = box.y + sun.y * box.h
  for (let top = 0, height = line.far, row = 0; top < size.h; top += height, row++) {
    const words = onGround[row % onGround.length]
    words.fresh()
    const below = Math.min(1, Math.max(0, (top - horizon) / Math.max(1, size.h - horizon)))
    height = line.far + (line.near - line.far) * Math.pow(below, 1.15)
    const width = height * 0.63
    const py = top + height / 2
    for (let left = 0; left < size.w; left += width) {
      const px = left + width / 2
      const u = (px - box.x) / box.w
      const v = (py - box.y) / box.h
      const tone = at(figure, px, py, 1)
      const depth = at(maps, px, py, 0)
      // The astronaut and the margin round him are not the ground's to write on.
      if (at(figure, px, py, 2) > 0.5) continue

      if (Math.hypot((u - earth.x) * imageAspect, v - earth.y) < earth.r * 1.02) {
        const r = at(poster, px, py, 0)
        const g = at(poster, px, py, 1)
        const b = at(poster, px, py, 2)
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        const letter = onEarth.next()
        const alpha = 0.6 + 0.4 * smooth(0.05, 0.6, lum)
        const char = letter === ' ' ? '·' : letter
        push('earth', px, py, height, char, r * 1.15 + 0.1, g * 1.15 + 0.16, b * 1.15 + 0.28, alpha)
      } else if (at(maps, px, py, 2) > 0.5 && at(maps, px, py - height, 2) <= 0.5) {
        // The ridge, drawn as a line that follows its slope.
        const skyline = (x: number) => {
          for (let y = py - height * 4; y <= py + height * 4; y += unit)
            if (at(maps, x, y, 2) > 0.5) return y
          return py + height * 4
        }
        const slope = (skyline(px + width) - skyline(px - width)) / (2 * width)
        const char = slope < -0.4 ? '/' : slope > 0.4 ? '\\' : '_'
        const near = Math.exp(-(((u - sun.x) / 0.3) ** 2))
        push(
          'ridge',
          px,
          py,
          height,
          char,
          0.8 + 0.2 * near,
          0.88 - 0.06 * near,
          1 - 0.55 * near,
          1
        )
      } else if (at(maps, px, py, 2) > 0.5) {
        // Words on the lit rock, dots in half shadow, nothing in the dark. A speck of
        // shadow takes its light from the letters beside it, so it cannot break a word.
        const lit = (at(figure, px - width, py, 1) + tone + at(figure, px + width, py, 1)) / 3
        if (lit <= 0.12) continue
        const char = lit > 0.34 ? words.next() : '·'
        const hills = 1 - smooth(0.17, 0.3, depth)
        const rocks = smooth(0.45, 0.7, depth)
        const layer = 0.5 + 0.62 * hills + 0.35 * rocks
        let alpha = Math.min(1, (0.06 + 0.94 * Math.pow(smooth(0.22, 0.92, lit), 1.5)) * layer)
        if (v > 0.82) alpha *= 1 - smooth(0.82, 1, v)
        const near = Math.exp(-(((u - sun.x) / 0.2) ** 2) - ((v - sun.y - 0.05) / 0.12) ** 2)
        const light = smooth(0.25, 0.95, lit) * (0.55 + 0.45 * Math.max(hills, rocks))
        const r = 0.3 + 0.62 * light + 0.5 * near
        const g = 0.42 + 0.52 * light + 0.16 * near
        const b = 0.95 + 0.05 * light - 0.42 * near
        push('ground', px, py, height, char, r, g, b, alpha)
      } else {
        const above = sun.y - v
        const glow =
          above > 0 ? Math.exp(-above / 0.035) * Math.exp(-(((u - sun.x) / 0.24) ** 2)) : 0
        if (random() < glow * 0.7) {
          const char = '=~-'[Math.floor(random() * 3)]
          push('sky', px, py, height, char, 1, 0.62, 0.34, 0.25 + 0.55 * glow)
        } else if (random() < 0.012) {
          const char = '·+*.'[Math.floor(random() * 4)]
          push('sky', px, py, height, char, 0.8, 0.86, 1, 0.4 + 0.4 * random())
        }
      }
    }
  }

  // ---- the astronaut ----
  const height = line.far
  const width = height * 0.63
  const inside = (x: number, y: number) => at(figure, x, y, 0) > 0.45
  for (let py = height / 2; py < size.h; py += height) {
    for (let px = width / 2; px < size.w; px += width) {
      if (!inside(px, py)) continue
      const left = !inside(px - width, py)
      const right = !inside(px + width, py)
      const up = !inside(px, py - height)
      if (left || right || up) {
        // The outline, drawn: the side the sun is on burns gold.
        const char = up && !left && !right ? '_' : left ? '(' : ')'
        push('astronaut', px, py, height, char, 1, right ? 0.8 : 0.92, right ? 0.42 : 0.86, 1)
      } else {
        const tone = at(figure, px, py, 1)
        const letter = onSuit.next()
        const char = letter === ' ' ? '·' : letter
        const alpha = 0.55 + 0.45 * tone
        push('astronaut', px, py, height, char, 0.8 + 0.2 * tone, 0.86 + 0.14 * tone, 1, alpha)
      }
    }
  }
  return { data: new Float32Array(out), count: out.length / FLOATS_PER_GLYPH }
}

/**
 * Puts the letters in orbit. The ones that leave last ride the rings, where the
 * words read in order; the rest are a faint dust around them.
 */
export function setOrbits(
  data: Float32Array,
  count: number,
  options: { earthPx: number; reach: number; charWidth: number; random: () => number }
) {
  const { earthPx, reach, charWidth, random } = options
  const index = new Map(CHARSET.map((c, i) => [c, i]))
  const latest = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => data[b * FLOATS_PER_GLYPH + 8] - data[a * FLOATS_PER_GLYPH + 8]
  )
  let next = 0
  /** How far each set of entries has been read out, so a second ring of a kind goes on. */
  const said = new Map<string[], number>()
  const inner = earthPx * 1.62
  // Far enough apart to read one from the next; a small screen has room for fewer.
  const gap = Math.max(charWidth * 4.8, (reach - inner) / RINGS.length)
  for (let ring = 0; ring < RINGS.length && next < count; ring++) {
    const radius = inner + ring * gap
    if (radius > reach) break
    // How far round a flat ellipse of this size is.
    const slots = Math.floor((radius * 4.386) / charWidth)
    const turns = (0.052 - ring * 0.0045) * (ring % 3 === 2 ? 0.7 : 1)
    const from = said.get(RINGS[ring]) ?? 0
    const words = fillRing(RINGS[ring], from, slots)
    said.set(RINGS[ring], from + words.count)
    for (let slot = 0; slot < slots && next < count; slot++) {
      const glyph = index.get(words.text[slot])
      if (glyph === undefined) continue
      // Reading order runs backwards round the ellipse, so the near side reads left to right.
      data.set([radius, 1 - slot / slots, turns, glyph], latest[next] * FLOATS_PER_GLYPH + 12)
      next++
    }
  }
  for (; next < count; next++) {
    const radius = inner + Math.pow(random(), 0.7) * (reach * 1.25 - inner)
    data.set([radius, random(), 0.02 + random() * 0.05, -1], latest[next] * FLOATS_PER_GLYPH + 12)
  }
}
