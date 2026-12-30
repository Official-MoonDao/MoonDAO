import { expect } from 'chai'
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { PROJECT_BUDGETS } from '../lib/home/fundingLedger'
import { HERO_ART } from '../components/home/citizen/heroIntro/art'
import {
  buildGlyphs,
  CHARSET,
  coverBox,
  FLOATS_PER_GLYPH,
  KINDS,
  parsePosition,
  setOrbits,
  type Samples,
} from '../components/home/citizen/heroIntro/layout'
import {
  frameAt,
  FULL_END,
  glyphTiming,
  REVEAL_START,
  SHORT_END,
} from '../components/home/citizen/heroIntro/timeline'
import {
  CODE,
  fillRing,
  PROPOSALS,
  reader,
  TEXTS,
} from '../components/home/citizen/heroIntro/words'

/** Every file under `folder` (from `ui/`) with one of these endings, on one line, evenly spaced. */
function readAll(folder: string, ending: string) {
  const files = readdirSync(join(process.cwd(), folder), { recursive: true }) as string[]
  return files
    .filter((file) => file.endsWith(ending))
    .map((file) => readFileSync(join(process.cwd(), folder, file), 'utf8'))
    .join(' ')
    .replace(/\s+/g, ' ')
}

/** A flat Moon under an empty sky: ground below the middle, lit on the left half only. */
function flatMoon(width = 600, height = 450, unit = 3): Samples {
  const cols = width / unit
  const rows = height / unit
  const poster = new Uint8ClampedArray(cols * rows * 4)
  const maps = new Uint8ClampedArray(cols * rows * 4)
  const figure = new Uint8ClampedArray(cols * rows * 4)
  for (let y = rows / 2; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4
      maps[i] = 128
      maps[i + 2] = 255
      figure[i + 1] = x < cols / 2 ? 255 : 0
    }
  }
  return { unit, cols, rows, poster, maps, figure }
}

function layOut() {
  let state = 7
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const glyphs = buildGlyphs({
    samples: flatMoon(),
    size: { w: 600, h: 450 },
    line: { far: 10, near: 20 },
    box: { x: 0, y: 0, w: 600, h: 450 },
    imageAspect: 4 / 3,
    earth: { x: 0.8, y: 0.2, r: 0.08 },
    sun: { x: 0.75, y: 0.5 },
    random,
  })
  const letters = Array.from({ length: glyphs.count }, (_, i) => {
    const [x, y, size, kind, , , , , leave, arrive, , glyph] = glyphs.data.subarray(
      i * FLOATS_PER_GLYPH
    )
    return { x, y, size, kind, leave, arrive, char: CHARSET[glyph] }
  })
  return { ...glyphs, letters, random }
}

describe('hero opening', () => {
  it('starts with nothing painted and ends with everything lit', () => {
    const first = frameAt(0, 'full')
    expect([first.earth, first.reveal, first.dawn, first.rise]).to.deep.equal([0, 0, 0, 0])
    expect(first.done).to.equal(false)
    const last = frameAt(FULL_END, 'full')
    expect([last.earth, last.reveal, last.dawn, last.rise]).to.deep.equal([1, 1, 1, 1])
    expect(last.glyphs).to.equal(false)
    expect(last.done).to.equal(true)
  })

  it('never steps backwards, and lights the Moon before the sun is up', () => {
    let before = frameAt(0, 'full')
    for (let t = 0.1; t <= FULL_END; t += 0.1) {
      const frame = frameAt(t, 'full')
      for (const key of ['earth', 'reveal', 'dawn', 'rise'] as const)
        expect(frame[key]).to.be.at.least(before[key])
      expect(frame.dawn).to.be.at.least(frame.rise)
      before = frame
    }
  })

  it('gives a returning visitor only the sunrise', () => {
    const first = frameAt(0, 'short')
    expect([first.reveal, first.dawn, first.glyphs]).to.deep.equal([1, 0, false])
    expect(frameAt(SHORT_END, 'short').done).to.equal(true)
    expect(SHORT_END).to.be.below(3)
  })

  it('has every letter in place before the earthlight turns it to paint', () => {
    for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      const [, arrive] = glyphTiming(kind, 1, 1, 1)
      expect(arrive, kind).to.be.below(REVEAL_START)
    }
  })

  it('places the picture where CSS object-fit: cover does', () => {
    const box = coverBox({ w: 1440, h: 900 }, { w: 2304, h: 1728 }, parsePosition('50% 12%'))
    expect(box.w).to.equal(1440)
    expect(box.h).to.equal(1080)
    expect(box.x).to.equal(0)
    expect(box.y).to.be.closeTo(-21.6, 1e-9)
  })

  it('writes on lit ground, leaves the dark empty, and sets near words larger', () => {
    const { letters } = layOut()
    const ground = letters.filter((l) => l.kind === KINDS.ground)
    expect(ground.length).to.be.greaterThan(200)
    expect(ground.every((l) => l.x < 310 && l.y > 225)).to.equal(true)
    const sizes = ground.map((l) => l.size)
    expect(Math.max(...sizes)).to.be.greaterThan(Math.min(...sizes) * 1.5)
    expect(letters.some((l) => l.kind === KINDS.ridge && l.char === '_')).to.equal(true)
    expect(letters.some((l) => l.kind === KINDS.earth)).to.equal(true)
  })

  it('starts every row of the ground with the start of an entry', () => {
    const { letters } = layOut()
    const rows = new Map<number, string>()
    for (const l of letters)
      if (l.kind === KINDS.ground) rows.set(l.y, (rows.get(l.y) ?? '') + l.char)
    const starts = [...rows.values()].map((row) =>
      [PROPOSALS, CODE, TEXTS].findIndex((entries) =>
        entries.some((entry) => entry.replace(/ /g, '').startsWith(row.slice(0, 12)))
      )
    )
    expect(starts).to.not.include(-1)
    // Proposals, code and texts all get their turn.
    expect(new Set(starts).size).to.equal(3)
  })

  it('runs the words round the Earth in reading order', () => {
    const { data, count, random } = layOut()
    setOrbits(data, count, { earthPx: 36, reach: 250, charWidth: 9, random })
    const orbits = Array.from({ length: count }, (_, i) => {
      const [radius, place, , glyph] = data.subarray(i * FLOATS_PER_GLYPH + 12)
      return { radius, place, glyph }
    })
    const inner = Math.min(...orbits.filter((o) => o.glyph >= 0).map((o) => o.radius))
    // Places run backwards round the ring, so reading order is from high to low.
    const ring = orbits
      .filter((o) => o.glyph >= 0 && o.radius === inner)
      .sort((a, b) => b.place - a.place)
      .map((o) => CHARSET[o.glyph])
      .join('')
    expect(ring.startsWith("THEINTERNET'SSPACE")).to.equal(true)
  })

  it('gives a small screen fewer rings, with room to read each one', () => {
    const radii = (reach: number) => {
      const { data, count, random } = layOut()
      setOrbits(data, count, { earthPx: 36, reach, charWidth: 7, random })
      const all = Array.from({ length: count }, (_, i) => i * FLOATS_PER_GLYPH)
        .filter((i) => data[i + 15] >= 0)
        .map((i) => Math.round(data[i + 12]))
      return [...new Set(all)].sort((a, b) => a - b)
    }
    const small = radii(200)
    expect(small.length).to.be.within(3, 5)
    for (let i = 1; i < small.length; i++) expect(small[i] - small[i - 1]).to.be.at.least(33)
    expect(radii(400).length).to.be.greaterThan(small.length)
  })

  it('fills a ring with whole entries, all the way round', () => {
    for (const slots of [40, 97, 230]) {
      const { text, count } = fillRing(PROPOSALS, 3, slots)
      expect(text.length).to.equal(slots)
      const said = text.split('·').map((part) => part.trim())
      expect(said.filter(Boolean)).to.deep.equal(PROPOSALS.slice(3, 3 + count))
    }
    // Shorter than any entry: what fits of one, rather than nothing.
    expect(fillRing(['LAUNCH'], 0, 4)).to.deep.equal({ text: 'LAUN', count: 1 })
  })

  it('reads entries out in order and can move on to the next', () => {
    const words = reader(['AB', 'C'])
    const read = (n: number) => Array.from({ length: n }, () => words.next()).join('')
    expect(read(10)).to.equal('AB · C · A')
    words.fresh()
    expect(read(1)).to.equal('C')
  })

  describe('is written with what is really MoonDAO’s', () => {
    it('code that is in the contracts', () => {
      const contracts = readAll('../subscription-contracts/src', '.sol')
      const gone = CODE.filter((line) => !contracts.includes(line))
      expect(gone, 'no longer in the contracts: replace in heroIntro/words.ts').to.deep.equal([])
    })

    it('lines that are in the Constitution or a published update', () => {
      const plain = (text: string) => text.replace(/’/g, "'").toUpperCase()
      const published = plain(
        readAll('content/docs/Governance', '.md') + readAll('content/updates', '.md')
      )
      const gone = TEXTS.filter((line) => !published.includes(line))
      expect(gone, 'no longer published: replace in heroIntro/words.ts').to.deep.equal([])
    })

    it('proposals with their numbers, each once', () => {
      const numbers = PROPOSALS.map((entry) => Number(/^MDP-(\d+) \S/.exec(entry)?.[1]))
      expect(numbers.every((n) => n > 0)).to.equal(true)
      expect(new Set(numbers).size).to.equal(numbers.length)
      // The ledger lists what members approved by name up to the end of 2024.
      const approved = PROJECT_BUDGETS.flatMap((entry) => entry.mdps ?? [])
      const early = numbers.filter((n) => n <= Math.max(...approved))
      expect(early.length).to.be.greaterThan(0)
      expect(approved).to.include.members(early)
    })
  })

  it('keeps the Earth and the sunrise inside both paintings', () => {
    for (const art of Object.values(HERO_ART)) {
      for (const value of [art.earth.x, art.earth.y, art.sun.x, art.sun.y]) {
        expect(value).to.be.above(0)
        expect(value).to.be.below(1)
      }
      expect(art.earth.y).to.be.below(art.sun.y)
    }
  })
})
