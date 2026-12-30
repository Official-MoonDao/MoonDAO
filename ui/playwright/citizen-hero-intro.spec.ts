import { expect, Page, test } from '@playwright/test'

// The homepage hero's opening. Run against a dev server with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/citizen-hero-intro.spec.ts

// Test browsers draw WebGL in software, which the opening turns down for real visitors.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } })

async function allowSoftwareDrawing(page: Page) {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext as (...args: any[]) => any
    ;(HTMLCanvasElement.prototype as any).getContext = function (type: string, options?: any) {
      if (options) delete options.failIfMajorPerformanceCaveat
      return real.call(this, type, options)
    }
  })
}

const scene = (page: Page) => page.locator('[data-cta-location="hero"] [data-intro]')
const still = (page: Page) => page.locator('[data-cta-location="hero"] picture img')
const canvas = (page: Page) => page.getByTestId('hero-intro')

const SCREENS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
]

for (const { name, ...screen } of SCREENS) {
  test.describe(`homepage hero opening, ${name}`, () => {
    test.use({ ...screen, deviceScaleFactor: 1 })

    test('writes the picture, lights it, and gives a returning visitor a short sunrise', async ({
      page,
    }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await allowSoftwareDrawing(page)
      await page.goto('/?intro=replay')
      await expect(scene(page)).toHaveAttribute('data-intro', /playing|done/)
      await expect(canvas(page)).toHaveAttribute('data-mode', 'full')
      // Fetching the layers early must not disturb the tags Next keeps in <head>.
      const repeated = await page.evaluate(() => {
        const tags = Array.from(document.head.querySelectorAll('link, meta'), (el) => el.outerHTML)
        // The site declares its favicon twice on every page.
        return tags.filter((tag, i) => tags.indexOf(tag) !== i && !tag.includes('favicon'))
      })
      expect(repeated).toEqual([])
      // The words that sell are there from the start, over the opening.
      await expect(page.getByTestId('hero-cta')).toBeVisible()
      expect(Number(await canvas(page).getAttribute('data-letters'))).toBeGreaterThan(500)
      await expect(scene(page)).toHaveAttribute('data-intro', 'done', { timeout: 150000 })

      await page.goto('/')
      await expect(canvas(page)).toHaveAttribute('data-mode', 'short')
      await expect(scene(page)).toHaveAttribute('data-intro', 'done')
      expect(errors).toEqual([])
    })

    test('keeps the finished picture for visitors who ask for less motion', async ({ page }) => {
      await allowSoftwareDrawing(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const layers: string[] = []
      page.on('request', (request) => {
        if (/firstlight-(land|tall)-(night|maps|figure)/.test(request.url()))
          layers.push(request.url())
      })
      await page.goto('/')
      await expect(scene(page)).toHaveAttribute('data-intro', 'still')
      // Nothing of the opening is downloaded for them.
      expect(layers).toEqual([])
      await expect(still(page)).toHaveCSS('opacity', '1')
      await expect(canvas(page)).toHaveCSS('opacity', '0')
      expect(await still(page).evaluate((img: HTMLImageElement) => img.currentSrc)).toContain(
        '/assets/home-hero/firstlight-'
      )
    })

    test('shows the finished picture when the browser cannot draw the opening', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        const real = HTMLCanvasElement.prototype.getContext as (...args: any[]) => any
        ;(HTMLCanvasElement.prototype as any).getContext = function (type: string, ...rest: any[]) {
          return type === 'webgl2' ? null : real.call(this, type, ...rest)
        }
      })
      await page.goto('/')
      await expect(scene(page)).toHaveAttribute('data-intro', /off|still/)
      await expect(still(page)).toHaveCSS('opacity', '1')
    })

    test('shows the finished picture when a layer fails to load', async ({ page }) => {
      await allowSoftwareDrawing(page)
      await page.route('**/firstlight-*-night.webp', (route) => route.abort())
      await page.goto('/')
      await expect(scene(page)).toHaveAttribute('data-intro', /off|still/)
      await expect(still(page)).toHaveCSS('opacity', '1')
    })
  })
}

test.describe('homepage hero opening, beside the headline', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })

  test('dims the letters behind the headline, not the ones next to it', async ({ page }) => {
    await allowSoftwareDrawing(page)
    await page.goto('/?intro=1')
    await expect(canvas(page)).toHaveAttribute('data-time', '1.0', { timeout: 60000 })
    // The rings in front of the Earth, level with the last line of the headline.
    const clip = { x: 940, y: 370, width: 440, height: 90 }
    const picture = (await page.screenshot({ clip })).toString('base64')
    const bright = await page.evaluate(async (data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const sheet = document.createElement('canvas')
      sheet.width = image.width
      sheet.height = image.height
      const ctx = sheet.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      const { data: rgba } = ctx.getImageData(0, 0, sheet.width, sheet.height)
      let count = 0
      for (let i = 0; i < rgba.length; i += 4) if (rgba[i] > 200) count++
      return count
    }, picture)
    expect(bright).toBeGreaterThan(800)
  })
})
