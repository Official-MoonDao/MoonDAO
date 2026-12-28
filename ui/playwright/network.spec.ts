import { expect, Page, test } from '@playwright/test'

// The network directory. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/network.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const citizens = (page: Page) => page.locator('#network-content a[href^="/citizen/"]')
const teams = (page: Page) => page.locator('#network-content a[href^="/team/"]')

async function openNetwork(page: Page, query = '') {
  await page.goto(`/network${query}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: 'Explore the Network' })).toBeVisible()
}

function shared() {
  test('shows a full page of citizens and moves through pages', async ({ page }) => {
    await openNetwork(page)
    await expect(citizens(page)).toHaveCount(20)
    const first = await citizens(page).first().getAttribute('href')
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(citizens(page).first()).not.toHaveAttribute('href', first!)
  })

  test('a search with no match can be cleared', async ({ page }) => {
    await openNetwork(page)
    await expect(citizens(page)).toHaveCount(20)
    await page.getByRole('textbox', { name: 'Search citizens' }).fill('zzqxnobody')
    await expect(page.getByText('No citizens match "zzqxnobody".')).toBeVisible()
    await page.getByRole('main').getByText('Clear search', { exact: true }).click()
    await expect(citizens(page)).toHaveCount(20)
  })

  test('links to a tab open on it, and a page past the end falls back', async ({ page }) => {
    await openNetwork(page, '?tab=teams&page=999')
    await expect(page.getByRole('button', { name: /^Teams/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(teams(page).first()).toBeVisible()
    await expect(page).not.toHaveURL(/page=999/)
  })

  test('the map lists places that open their citizens', async ({ page }) => {
    await openNetwork(page, '?tab=map')
    const places = page.locator('#network-content li button')
    await expect(places.first()).toBeVisible()
    await places.first().click()
    await expect(page.locator('#point-modal, #close-modal').first()).toBeVisible()
  })

  test('/map opens the globe, and the page still scrolls past it', async ({ page }) => {
    await page.goto('/map', { waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(/\/network\?tab=map/)
    const canvas = page.locator('#network-content canvas').first()
    await expect(canvas).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible({ timeout: 20000 })
    await expect(canvas).toHaveCSS('touch-action', 'pan-y')
  })

  test('without WebGL the map is flat and the page stays up', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext as any
      HTMLCanvasElement.prototype.getContext = function (kind: string, ...rest: any[]) {
        return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest)
      } as any
    })
    await openNetwork(page, '?tab=map')
    const dots = page.locator('#network-content button[title]')
    await expect(dots.first()).toBeVisible({ timeout: 20000 })
    expect(await dots.count()).toBeGreaterThan(20)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('nothing overflows sideways', async ({ page }) => {
    for (const tab of ['citizens', 'teams', 'map']) {
      await openNetwork(page, `?tab=${tab}`)
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(over, tab).toBeLessThanOrEqual(0)
    }
  })
}

test.describe('network on a phone', shared)

test.describe('network on a desktop', () => {
  test.use(DESKTOP)
  shared()
})
