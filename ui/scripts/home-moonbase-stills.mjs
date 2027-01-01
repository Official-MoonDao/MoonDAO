// Bakes the pictures behind the homepage's Moon base section from Moon Base Zero.
//
// Run against a dev server:
//   node scripts/home-moonbase-stills.mjs [baseUrl] [--grade-only] [--only=land,lines-land]
//
// It photographs /moonbase/stills (which only exists in development) once per step,
// colors the frames to match the homepage, traces the blueprint of each step's
// machines, and writes public/assets/home-base/*.webp plus the label positions in
// const/homeMoonBaseMarks.json. Raw captures are kept in .next/home-stills so the
// colors can be redone with --grade-only.
//
// CHROMIUM_PATH points it at a browser Playwright did not install itself.
//
// Re-run it after the models, the light or lib/home/moonBaseStage.ts change.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAW = path.join(ROOT, '.next', 'home-stills')
const OUT = path.join(ROOT, 'public', 'assets', 'home-base')
const MARKS = path.join(ROOT, 'const', 'homeMoonBaseMarks.json')

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
const base = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://localhost:3000'
const only = flags
  .find((f) => f.startsWith('--only='))
  ?.slice(7)
  .split(',')

const W = 2560
const H = 1440
const LADDER = ['land', 'drive', 'water', 'night']
const upTo = (n) => LADDER.slice(0, n)

const SHOTS = {
  ground: { steps: [], town: false, night: false, pass: 'beauty' },
  land: { steps: upTo(1), town: false, night: false, pass: 'beauty' },
  drive: { steps: upTo(2), town: false, night: false, pass: 'beauty' },
  night: { steps: upTo(3), town: false, night: true, pass: 'beauty' },
  base: { steps: upTo(4), town: true, night: false, pass: 'beauty' },
  'matte-ground': { steps: [], town: false, night: false, pass: 'matte' },
  'matte-land': { steps: upTo(1), town: false, night: false, pass: 'matte' },
  'matte-base': { steps: upTo(4), town: true, night: false, pass: 'matte' },
  ...Object.fromEntries(
    [0, 1, 2, 3, 4].map((n) => [
      `normals-${n}`,
      { steps: upTo(n), town: false, night: false, pass: 'normals' },
    ])
  ),
}

const FRAMES = [
  { name: 'ground', matte: 'matte-ground' },
  { name: 'land', matte: 'matte-land' },
  { name: 'drive', matte: 'matte-land' },
  { name: 'night', matte: 'matte-land', night: true },
  { name: 'base', matte: 'matte-base' },
]

const raw = (name) => path.join(RAW, `${name}.png`)
const pixels = async (name, channels = 3) => {
  const img = sharp(raw(name)).resize(W, H).toColourspace('srgb').removeAlpha()
  const { data } = await (channels === 1 ? img.greyscale() : img)
    .raw()
    .toBuffer({ resolveWithObject: true })
  return data
}

// Waits until a few frames in a row have had nothing new streamed into the scene.
async function settle(page, quietPolls) {
  let last = ''
  let quiet = 0
  for (let i = 0; quiet < quietPolls; i++) {
    if (i > 120) throw new Error('the scene never settled')
    await page.waitForTimeout(1000)
    const now = await page.evaluate(() => (window.__frames > 3 ? window.__streamed : ''))
    quiet = now && now === last ? quiet + 1 : 0
    last = now
  }
}

async function capture() {
  const wanted = Object.keys(SHOTS).filter((name) => !only || only.includes(name))
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  })
  // Everything loads at a small size, where a frame is quick, and is shot at full size.
  const page = await browser.newPage({
    viewport: { width: W / 4, height: H / 4 },
    deviceScaleFactor: 1,
  })
  await page.goto(`${base}/moonbase/stills`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => window.__ready && window.__frames > 2, null, {
    timeout: 180_000,
  })
  // Only the scene. Left in, the site's own header ends up painted across the sky.
  await page.addStyleTag({
    content: `body * { visibility: hidden !important; }
      canvas { visibility: visible !important; }`,
  })
  await settle(page, 10)
  await page.setViewportSize({ width: W, height: H })
  for (const name of wanted) {
    await page.evaluate((shot) => window.__setShot(shot), SHOTS[name])
    // Models and textures stream in behind a new shot.
    await settle(page, 2)
    await page.screenshot({ path: raw(name), timeout: 240_000 })
    console.log(`captured ${name}`)
  }
  const stage = await page.evaluate(() => ({ marks: window.__marks, earth: window.__earth }))
  await writeFile(path.join(RAW, 'stage.json'), JSON.stringify(stage))
  await browser.close()
}

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const ramp = (stops, t) => {
  let i = 1
  while (i < stops.length - 1 && t > stops[i][0]) i++
  const [t0, a] = stops[i - 1]
  const [t1, b] = stops[i]
  const f = clamp((t - t0) / (t1 - t0))
  return a.map((v, c) => v + (b[c] - v) * f)
}
const lut = (stops, n = 1024) => Array.from({ length: n + 1 }, (_, i) => ramp(stops, i / n))

// The homepage's own evening, from the skyline up to --night.
const SKY = lut([
  [0, [1, 0.62, 0.27]],
  [0.06, [0.92, 0.43, 0.34]],
  [0.17, [0.54, 0.25, 0.52]],
  [0.36, [0.21, 0.14, 0.56]],
  [0.68, [0.07, 0.075, 0.35]],
  [1, [0.027, 0.043, 0.204]],
])
const NIGHT_SKY = lut([
  [0, [0.075, 0.09, 0.33]],
  [0.35, [0.04, 0.055, 0.25]],
  [1, [0.027, 0.043, 0.204]],
])
// Gray soil, by how bright it is, to violet shade and warm light.
const SOIL = lut([
  [0, [0.02, 0.022, 0.12]],
  [0.2, [0.13, 0.115, 0.29]],
  [0.45, [0.44, 0.39, 0.56]],
  [0.7, [0.82, 0.75, 0.8]],
  [1, [1, 0.985, 0.955]],
])
const NIGHT_SOIL = lut([
  [0, [0.02, 0.028, 0.13]],
  [0.12, [0.06, 0.075, 0.25]],
  [0.5, [0.5, 0.52, 0.68]],
  [1, [1, 0.99, 0.97]],
])

/** The highest ground in each column, which is where the evening light starts. */
function skylineOf(matte) {
  const line = new Float32Array(W)
  for (let x = 0; x < W; x++) {
    let y = 0
    while (y < H && matte[y * W + x] < 128) y++
    line[x] = y
  }
  return line
}

async function grade({ name, matte: matteName, night }, earth) {
  const rgb = await pixels(name)
  const matte = await pixels(matteName, 1)
  // The bare ground's skyline for every frame, so the sky holds still as hardware
  // goes up in front of it.
  const line = [...skylineOf(await pixels('matte-ground', 1))].sort((a, b) => a - b)
  const horizon = line[W >> 1]
  const sky = night ? NIGHT_SKY : SKY
  const soil = night ? NIGHT_SOIL : SOIL
  const out = Buffer.alloc(W * H * 3)
  // Earth hangs near the edge of a wide view, which stretches it, so it is found by
  // angle from its center and not by distance across the picture.
  const tan = Math.tan((earth.fov * Math.PI) / 360)
  const ray = (px, py) => {
    const v = [((px / W) * 2 - 1) * tan * (W / H), (1 - (py / H) * 2) * tan, 1]
    const length = Math.hypot(...v)
    return v.map((c) => c / length)
  }
  const toEarth = ray((earth.x / 100) * W, (earth.y / 100) * H)
  const pixelAngle = (2 * tan) / H
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3
      const r = rgb[i] / 255
      const g = rgb[i + 1] / 255
      const b = rgb[i + 2] / 255
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const solid = clamp((matte[y * W + x] / 255 - 0.2) / 0.6)
      // Brightest low on the left, where the sun has just been.
      const lift = 0.13 * Math.abs(x / W - 0.3)
      const s = sky[Math.round(clamp(1 - y / horizon + lift) * 1024)]
      const l = soil[Math.round(clamp(lum) * 1024)]
      const off = Math.acos(clamp(ray(x, y).reduce((sum, c, i) => sum + c * toEarth[i], 0)))
      const disc = clamp((earth.angle - off) / pixelAngle / 3 + 0.5)
      const front = Math.max(disc, clamp((lum - 0.55) / 0.2))
      for (let c = 0; c < 3; c++) {
        const v = [r, g, b][c]
        // The Milky Way is only a hint in an evening sky. Earth and the bright stars
        // stand in front of it in their own colors, Earth's dark side included.
        const hint = 1 - (1 - s[c]) * (1 - v * (night ? 0.6 : 0.3))
        const above = hint + (v * 1.08 + 0.025 * (c + 1) - hint) * front
        // The duotone carries the light; what color the hardware has goes back on top.
        const below = l[c] + (v - lum) * 1.35
        out[i + c] = Math.round(clamp(above + (below - above) * solid) * 255)
      }
    }
  }
  const info = await sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 74, effort: 6, smartSubsample: true })
    .toFile(path.join(OUT, `${name}.webp`))
  console.log(`${name}.webp ${Math.round(info.size / 1024)} KB`)
}

/** Everything `step` adds to the scene, as white on black. */
async function addedBy(n) {
  const before = await pixels(`normals-${n}`)
  const after = await pixels(`normals-${n + 1}`)
  const mask = Buffer.alloc(W * H)
  for (let i = 0; i < W * H; i++) {
    let d = 0
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(after[i * 3 + c] - before[i * 3 + c]))
    mask[i] = d > 10 ? 255 : 0
  }
  const image = { raw: { width: W, height: H, channels: 1 } }
  // Out with single-pixel shimmer, then close the holes left inside the machines.
  const clean = await sharp(mask, image)
    .median(3)
    .blur(2.2)
    .threshold(70)
    .extractChannel(0)
    .raw()
    .toBuffer()
  return { after, mask: clean }
}

async function blueprint(step, n) {
  const { after, mask } = await addedBy(n)
  const edge = new Float32Array(W * H)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      if (!mask[i]) continue
      let e = 0
      for (let c = 0; c < 3; c++) {
        const at = (dx, dy) => after[(i + dy * W + dx) * 3 + c]
        e = Math.max(e, Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)))
      }
      // A machine's own outline counts even where it faces the way the ground does.
      const rim = !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]
      edge[i] = rim ? 1 : clamp((e - 26) / 90)
    }
  }
  const out = Buffer.alloc(W * H * 4)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      const line = Math.max(
        edge[i],
        0.55 * Math.max(edge[i - 1], edge[i + 1], edge[i - W], edge[i + W])
      )
      if (!line && !mask[i]) continue
      // A dark body behind the lines, so they read over bright soil.
      const a = Math.max(line, mask[i] ? 0.62 : 0)
      out[i * 4] = Math.round(12 + (150 - 12) * line)
      out[i * 4 + 1] = Math.round(24 + (247 - 24) * line)
      out[i * 4 + 2] = Math.round(104 + (255 - 104) * line)
      out[i * 4 + 3] = Math.round(a * 255)
    }
  }
  const info = await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 72, alphaQuality: 80, effort: 6 })
    .toFile(path.join(OUT, `lines-${step}.webp`))
  console.log(`lines-${step}.webp ${Math.round(info.size / 1024)} KB`)
  return mask
}

/** The top of a machine: the highest marked pixel straight above where it stands. */
function topOf(mask, { x, y }) {
  const cx = Math.round((x / 100) * W)
  const foot = Math.round((y / 100) * H)
  let top = foot
  for (let dx = -14; dx <= 14; dx++) {
    let gap = 0
    for (let py = foot; py > 0 && gap < 30; py--) {
      if (mask[py * W + cx + dx]) {
        gap = 0
        top = Math.min(top, py)
      } else gap++
    }
  }
  return Math.round((top / H) * 1000) / 10
}

await mkdir(RAW, { recursive: true })
if (!flags.includes('--grade-only')) await capture()

if (Object.keys(SHOTS).every((name) => existsSync(raw(name)))) {
  const { marks, earth } = JSON.parse(await readFile(path.join(RAW, 'stage.json'), 'utf8'))
  for (const frame of FRAMES) await grade(frame, earth)
  const positions = {}
  for (const [n, step] of LADDER.entries()) {
    const mask = await blueprint(step, n)
    for (const mark of marks.filter((m) => m.step === step)) {
      positions[mark.id] = { x: Math.round(mark.x * 10) / 10, y: topOf(mask, mark) }
    }
  }
  await writeFile(MARKS, `${JSON.stringify(positions, null, 2)}\n`)
} else console.log('some captures are missing, so nothing was graded')
