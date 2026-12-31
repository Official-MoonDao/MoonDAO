// Captures the still frames the Moon Base Zero tour shows on phones,
// low-power machines and reduced motion, from the live 3D tour itself.
//
// Run against a dev server that serves the tour:
//   node scripts/moonbase-tour-stills.mjs [baseUrl] [shot...]
// (default http://localhost:3000 and every shot). Writes public/moonbase-tour/<shot>.webp.
// CHROMIUM_PATH points it at a browser Playwright did not install itself.
//
// Stops that share a camera shot share a frame, so this captures one per
// shot; lib/moonbase-tour/stops.ts maps each stop to its file. Re-run it
// after the base, the camera framing or the models change.
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const [BASE = 'http://localhost:3000', ...only] = process.argv.slice(2)
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'moonbase-tour')

// shot file name -> a tour stop that frames it
const SHOTS = {
  base: 'arrival',
  power: 'power',
  comms: 'comms',
  habitat: 'habitat',
  rover: 'rover',
  landing: 'race',
  lander: 'bet',
  orbit: 'explore',
}

const VIEWPORT = { width: 1600, height: 900 }
const OUT_WIDTH = 1280
// The camera glides for 2.5 s; terrain and models stream in behind it. On a machine without
// a GPU the same glide takes minutes, so each stop is also watched until it stops moving:
// two looks in a row, this far apart, that differ by less than this much grey per pixel.
// Not zero: rovers drive through some of the shots.
const SETTLE_MS = 9000
const LOOK_EVERY_MS = 5000
const STILL_BELOW = 0.8
const GIVE_UP_AFTER = 60

// Everything but the scene's canvas, so the frames carry no cards, rail,
// header or shading (the tour lays its own shading over the still).
const HIDE_UI = `
  body * { visibility: hidden !important; }
  canvas { visibility: visible !important; }
  html, body { background: #010208 !important; }
`

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args:
    process.platform === 'win32'
      ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
      : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
await mkdir(OUT, { recursive: true })

await page.goto(`${BASE}/moonbase/tour?globe=1`, { waitUntil: 'load', timeout: 180_000 })
// TourScene fades the globe in once its terrain is ready.
await page.waitForFunction(
  () => {
    const c = document.querySelector('canvas')
    const wrap = c?.closest('.transition-opacity.duration-1000')
    return !!wrap && wrap.classList.contains('opacity-100')
  },
  null,
  { timeout: 180_000 }
)
await page.addStyleTag({ content: HIDE_UI })

const look = async () => {
  const jpeg = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 240_000 })
  return sharp(jpeg).resize(160, 90, { fit: 'fill' }).greyscale().raw().toBuffer()
}

async function holdStill(shot) {
  let before = await look()
  let quiet = 0
  for (let i = 0; i < GIVE_UP_AFTER; i++) {
    await page.waitForTimeout(LOOK_EVERY_MS)
    const now = await look()
    let moved = 0
    for (let k = 0; k < now.length; k++) moved += Math.abs(now[k] - before[k])
    before = now
    quiet = moved / now.length < STILL_BELOW ? quiet + 1 : 0
    if (quiet === 2) return
  }
  console.warn(`${shot} never held still`)
}

for (const [shot, stop] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(shot)) continue
  await page.evaluate((id) => {
    window.location.hash = id === 'arrival' ? '' : id
    if (id === 'arrival') window.scrollTo({ top: 0, behavior: 'auto' })
  }, stop)
  // Let the scroll arrive first: on a slow machine the camera is still at the last stop.
  await page.waitForFunction(
    (id) => {
      const index = (all, test) => Array.from(all).findIndex(test)
      const section = index(
        document.querySelectorAll('[data-tour-stop]'),
        (el) => el.dataset.tourStop === id
      )
      const rail = document.querySelectorAll('nav[aria-label="Moon Base Zero tour"] button')
      return section >= 0 && index(rail, (el) => el.ariaCurrent === 'step') === section
    },
    stop,
    { timeout: 120_000 }
  )
  await page.waitForTimeout(SETTLE_MS)
  await holdStill(shot)
  const active = await page.evaluate(
    () => document.querySelector('[aria-current=step]')?.textContent ?? null
  )
  const png = await page.screenshot({ type: 'png', timeout: 240_000 })
  const file = path.join(OUT, `${shot}.webp`)
  const info = await sharp(png).resize({ width: OUT_WIDTH }).webp({ quality: 62 }).toFile(file)
  console.log(`${shot.padEnd(8)} (${stop}, rail: ${active}) -> ${Math.round(info.size / 1024)} KB`)
}

await browser.close()
