import { expect, Page, test } from '@playwright/test'

// Team profiles. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/team.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

// LifeShip: a long-standing team with items for sale that never end.
async function openTeam(page: Page) {
  await page.goto('/team/2', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
}

function shared() {
  test('says where each contact link goes', async ({ page }) => {
    await openTeam(page)
    await expect(page.getByRole('link', { name: 'Website', exact: true })).toBeVisible()
  })

  test('counts only what the team has, and matches the list', async ({ page }) => {
    await openTeam(page)
    const fact = page.getByRole('link', { name: /for sale$/ })
    const count = Number((await fact.textContent())!.match(/^\d+/)![0])
    await expect(page.locator('#team-marketplace article')).toHaveCount(count)
    await expect(page.locator('header li', { hasText: /^0 / })).toHaveCount(0)
  })

  test('header counts sit on one line', async ({ page }) => {
    await openTeam(page)
    await expect(page.locator('header li', { hasText: /members?$/ })).toBeVisible()
    const rows = await page.locator('header ul li').evaluateAll((els) => {
      const items = els.map((el) => {
        const figure = el.querySelector('strong') ?? el
        const box = figure.getBoundingClientRect()
        return { top: box.top, left: box.left }
      })
      items.sort((a, b) => a.top - b.top || a.left - b.left)
      const groups: number[][] = []
      for (const item of items) {
        const row = groups.find((group) => Math.abs(group[0] - item.top) < 8)
        if (row) row.push(item.top)
        else groups.push([item.top])
      }
      return groups.map((group) => Math.max(...group) - Math.min(...group))
    })
    expect(rows.length).toBeGreaterThan(0)
    for (const spread of rows) expect(spread).toBeLessThan(1)
  })

  test('nothing overflows sideways', async ({ page }) => {
    await openTeam(page)
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}

test.describe('phone', shared)

test.describe('desktop', () => {
  test.use(DESKTOP)
  shared()
})

test('an old shared item link opens the item, but only for its own team', async ({ request }) => {
  const own = await request.get('/team/2?listing=2', { maxRedirects: 0 })
  expect(own.headers().location).toBe('/marketplace/2')
  const other = await request.get('/team/9?listing=2', { maxRedirects: 0 })
  expect(other.status()).toBe(200)
})

test('what the team sells is in the page before scripts run', async ({ request }) => {
  const html = await (await request.get('/team/2')).text()
  expect(html).toContain('href="/marketplace/2"')
})
