// Photographs each race on Moon Base Zero, for the phones and low-power computers that see
// the base as a still until they ask for 3D. See lib/lunar-atlas/raceStills.ts.
//
// Run against a running site:
//   node scripts/moonbase-race-stills.mjs [baseUrl] [--only=ice,habitat]
//
// Writes public/moonbase-races/<race>.webp. CHROMIUM_PATH points it at a browser Playwright
// did not install itself. Re-run it after the models, the light or the layout change.
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'moonbase-races')
const args = process.argv.slice(2)
const base = args.find((a) => !a.startsWith('--')) ?? 'http://localhost:3000'
const only = args
  .find((a) => a.startsWith('--only='))
  ?.slice(7)
  .split(',')

const { sharedGoals } = JSON.parse(
  await readFile(path.join(ROOT, 'lib', 'lunar-atlas', 'seed', 'atlas.dataset.json'), 'utf8')
)
const races = sharedGoals
  .filter((goal) => goal.projectIds.length > 1)
  .map((goal) => goal.id)
  .filter((id) => !only || only.includes(id.replace('shared-', '')))

// The picture is the base under the site's header, with the panels put away. A race is framed
// for the part its panel leaves free, so the edges are bare ground and are cut off. The scene
// loads and moves at a small size, where software drawing keeps up, and is only photographed
// at the full one.
const HEADER = 64
const FULL = { width: 1200, height: 900 }
const CROP = { left: 120, top: 90, width: 960, height: 720 }
const SMALL = { width: 800, height: 420 }
const viewport = ({ width, height }) => ({ width, height: height + HEADER })

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
})
const page = await browser.newPage({ viewport: viewport(SMALL) })
await page.goto(`${base}/moonbase?globe=1`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
await page.waitForSelector('canvas', { timeout: 180_000 })
await page.getByRole('button', { name: 'Hide panels' }).dispatchEvent('click')
await page.addStyleTag({ content: '[class*="hide"]{visibility:hidden}' })

// Settled once three pictures in a row are the same: the camera has arrived and nothing more
// is streaming in. "The same" is by area, because astronauts walk and diggers dig in some of
// them. That changes a sliver of the picture, and a moving camera changes most of it.
const shoot = (size) => page.screenshot({ clip: { x: 0, y: HEADER, ...size }, timeout: 240_000 })
const small = (png) => sharp(png).resize(160, 120).greyscale().raw().toBuffer()
async function settled() {
  let last
  let quiet = 0
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(3000)
    const now = await small(await shoot(SMALL))
    const moved = last ? now.filter((v, j) => Math.abs(v - last[j]) > 6).length / now.length : 1
    quiet = moved < 0.03 ? quiet + 1 : 0
    if (quiet >= 2) return
    last = now
  }
  throw new Error('the scene never settled')
}

await mkdir(OUT, { recursive: true })
for (const id of races) {
  await page.evaluate(
    (race) =>
      window.next.router.replace(
        { pathname: '/moonbase', query: { globe: '1', race } },
        undefined,
        {
          shallow: true,
        }
      ),
    id
  )
  const name = `${id.replace('shared-', '')}.webp`
  await settled()
  await page.setViewportSize(viewport(FULL))
  await page.waitForTimeout(4000)
  await sharp(await shoot(FULL))
    .extract(CROP)
    .webp({ quality: 82 })
    .toFile(path.join(OUT, name))
  await page.setViewportSize(viewport(SMALL))
  console.log(name)
}
await browser.close()
