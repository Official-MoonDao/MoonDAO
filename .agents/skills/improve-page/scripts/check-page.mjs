#!/usr/bin/env node
// Opens a page the way different visitors would, saves a screenshot of each and
// prints what is broken. Run it from ui/, against a server that is already up:
//   node ../.agents/skills/improve-page/scripts/check-page.mjs /network --out /tmp/shots
//
//   --base <url>     default http://127.0.0.1:3000
//   --out <dir>      where screenshots go (required)
//   --only <a,b>     phone, small, tablet, desktop, wide, no-webgl, slow, no-js
//   --wait <ms>      time to settle before the screenshot, default 2500
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const { chromium } = createRequire(path.join(process.cwd(), 'package.json'))('@playwright/test')

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? fallback : args.splice(at, 2)[1]
}
const base = option('base', 'http://127.0.0.1:3000')
const out = option('out')
const only = option('only')?.split(',')
const wait = Number(option('wait', 2500))
const route = args[0]
if (!route || !out) {
  console.error('Usage: check-page.mjs <path> --out <dir> [--base url] [--only a,b] [--wait ms]')
  process.exit(2)
}

const phone = { width: 390, height: 844, isMobile: true }
const desktop = { width: 1440, height: 900 }
const VISITORS = {
  phone,
  small: { width: 320, height: 640, isMobile: true },
  tablet: { width: 820, height: 1180, isMobile: true },
  desktop,
  wide: { width: 1920, height: 1080 },
  'no-webgl': { ...desktop, noWebgl: true },
  slow: { ...phone, slow: true },
  'no-js': { ...phone, noJs: true },
}
const unknown = only?.filter((name) => !VISITORS[name])
if (unknown?.length) {
  console.error(`Unknown visitor: ${unknown.join(', ')}`)
  process.exit(2)
}

// The first request also gives a dev server time to compile the page.
try {
  await fetch(base + route, { signal: AbortSignal.timeout(90000) })
} catch (error) {
  console.error(
    `No answer from ${base} (${error.cause?.code ?? error.name}). Is preview.sh running?`
  )
  process.exit(2)
}

mkdirSync(out, { recursive: true })
const system = '/opt/pw-browsers/chromium'
const browser = await chromium.launch({
  executablePath: existsSync(system) ? system : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
let broken = 0

// One at a time: several WebGL pages at once can run a small machine out of memory.
for (const [name, visitor] of Object.entries(VISITORS)) {
  if (only && !only.includes(name)) continue
  const { width, height, isMobile = false, noWebgl, slow, noJs } = visitor
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile,
    hasTouch: isMobile,
    javaScriptEnabled: !noJs,
  })
  const page = await context.newPage()
  const errors = new Set()
  const failed = new Set()
  page.on('pageerror', (error) => errors.add(error.message.split('\n')[0].slice(0, 160)))
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().startsWith(base)) {
      failed.add(`${response.status()} ${response.url().slice(base.length, base.length + 100)}`)
    }
  })
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'false'))
  if (noWebgl) {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return String(kind).startsWith('webgl') ? null : original.call(this, kind, ...rest)
      }
    })
  }
  if (slow) {
    // Holds back late chunks and pictures, so the screenshot shows the loading state.
    await page.route(
      /\.(webp|jpe?g|png|glb|json)(\?|$)|_next\/image|chunks\/(?!main|webpack|framework|pages)/,
      async (r) => {
        await new Promise((done) => setTimeout(done, 5000))
        await r.continue().catch(() => {})
      }
    )
  }

  const problems = []
  const notes = []
  try {
    const response = await page.goto(base + route, {
      waitUntil: 'domcontentloaded',
      timeout: 90000,
    })
    await page.waitForTimeout(wait)
    if (!response.ok()) problems.push(`page answered ${response.status()}`)
    const found = await page.evaluate(() => {
      const root = document.documentElement
      const over = root.scrollWidth - root.clientWidth
      const describe = (el) =>
        `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${(
          el.textContent ||
          el.getAttribute('alt') ||
          ''
        )
          .trim()
          .slice(0, 30)}"`
      // The first text or box under the header artwork must not sit against it.
      const header = [...document.querySelectorAll('main header, header')].find(
        (el) => !el.closest('nav') && el.offsetHeight > 60
      )
      const isShown = (el) => {
        const { backgroundColor, borderTopWidth, visibility } = getComputedStyle(el)
        const { width, height } = el.getBoundingClientRect()
        if (visibility === 'hidden' || width < 8 || height < 8) return false
        return (
          [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) ||
          el.matches('img, video, iframe, input, select, button') ||
          backgroundColor !== 'rgba(0, 0, 0, 0)' ||
          borderTopWidth !== '0px'
        )
      }
      const tops = [...(header?.nextElementSibling?.querySelectorAll('*') ?? [])]
        .filter(isShown)
        .map((el) => el.getBoundingClientRect().top)
      return {
        gap: tops.length ? Math.min(...tops) - header.getBoundingClientRect().bottom : null,
        over,
        wide:
          over > 0
            ? [...document.querySelectorAll('body *')]
                .filter((el) => el.getBoundingClientRect().right > root.clientWidth + 1)
                .slice(0, 3)
                .map(describe)
            : [],
        headings: document.querySelectorAll('h1').length,
        crashed: document.body.innerText.includes('Something went wrong on this page'),
        images: [...document.images]
          .filter((img) => img.complete && img.currentSrc && !img.naturalWidth)
          .map((img) => img.currentSrc.slice(0, 120)),
        unnamed: [...document.querySelectorAll('main button, main a[href]')]
          .filter((el) => el.checkVisibility?.() !== false)
          .filter(
            (el) =>
              !el.innerText?.trim() &&
              !el.getAttribute('aria-label') &&
              !el.title &&
              !el.querySelector('img[alt]:not([alt=""]), svg title')
          ).length,
      }
    })
    if (found.crashed) problems.push('the error screen replaced the page')
    // `next dev` delivers styles through scripts, so without them only the text is real.
    const unstyled = noJs && (await response.text()).includes('"buildId":"development"')
    if (unstyled) notes.push('unstyled on a dev server: judge the text here, the look on --prod')
    if (found.over > 0 && !unstyled)
      problems.push(`scrolls sideways by ${found.over}px: ${found.wide.join(', ')}`)
    if (found.gap !== null && found.gap < 16 && !unstyled)
      problems.push(`the page starts ${Math.round(found.gap)}px under its header, not 16px or more`)
    if (found.headings !== 1) problems.push(`${found.headings} h1 headings`)
    const ours = found.images.filter((src) => src.startsWith(base))
    if (ours.length && !slow) problems.push(`broken images: ${ours.slice(0, 3).join(', ')}`)
    // Other sites' pictures may only be blocked by this machine's network.
    found.images
      .filter((src) => !src.startsWith(base))
      .slice(0, 3)
      .forEach((src) => notes.push(`did not load: ${src}`))
    if (found.unnamed) problems.push(`${found.unnamed} links or buttons with no name`)
  } catch (error) {
    problems.push(error.message.split('\n')[0])
  }
  const file = path.join(out, `${name}.png`)
  await page.screenshot({ path: file }).catch(() => problems.push('no screenshot'))
  broken += problems.length ? 1 : 0
  console.log(`\n${name} (${width}px) ${problems.length ? 'PROBLEMS' : 'ok'}  ${file}`)
  problems.forEach((problem) => console.log(`  - ${problem}`))
  notes.forEach((note) => console.log(`  note: ${note}`))
  // Listed, not counted: placeholder client IDs cause some of these locally.
  errors.forEach((error) => console.log(`  page error: ${error}`))
  failed.forEach((request) => console.log(`  failed: ${request}`))
  await context.close()
}

await browser.close()
console.log('\nNow look at every screenshot. This script cannot tell whether a page looks right.')
process.exit(broken ? 1 : 0)
