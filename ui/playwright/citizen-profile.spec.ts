import { expect, Page, test } from '@playwright/test'

// Citizen profiles. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/citizen-profile.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const HISTORY = '**/api/contributions/history?**'

const contribution = {
  key: 'test-1',
  cycleId: 20253,
  title: 'Ran a workshop',
  description: 'What was done.',
  links: ['https://example.com/notes'],
  area: '',
  createdAt: 1757000000,
}

async function openCitizen(page: Page, history: { status?: number; entries?: unknown[] }) {
  const entries = history.entries ?? []
  await page.route(HISTORY, (route) =>
    route.fulfill({
      status: history.status ?? 200,
      json: { entries, total: entries.length, nextOffset: null },
    })
  )
  await page.route('**/api/hats/**', (route) => route.fulfill({ json: { currentHats: [] } }))
  await page.goto('/citizen/1', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
}

function shared() {
  test('says where each contact link goes', async ({ page }) => {
    await openCitizen(page, {})
    await expect(page.getByRole('link', { name: 'Website', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'X', exact: true }).first()).toHaveAttribute(
      'href',
      /^https:\/\/x\.com\/\w+$/
    )
  })

  test('shows contributions, and nothing overflows sideways', async ({ page }) => {
    await openCitizen(page, { entries: [contribution] })
    await expect(page.getByRole('heading', { name: 'Ran a workshop' })).toBeVisible()
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })

  test('says so when there is nothing to show, instead of boxes that vanish', async ({ page }) => {
    await openCitizen(page, {})
    await expect(page.getByText('No projects or contributions to show yet.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Contributions' })).toHaveCount(0)
  })

  test('does not call a failed read empty', async ({ page }) => {
    await openCitizen(page, { status: 500 })
    await expect(page.getByText('Contributions couldn’t be loaded.')).toBeVisible()
    await expect(page.getByText('No projects or contributions to show yet.')).toHaveCount(0)
  })
}

test.describe('phone', shared)

test.describe('desktop', () => {
  test.use(DESKTOP)
  shared()
})

test('a visitor does not load what only the owner sees', async ({ page }) => {
  const queries: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/tableland/query')) queries.push(request.url())
  })
  await openCitizen(page, {})
  await expect(page.getByText('No projects or contributions to show yet.')).toBeVisible()
  await page.waitForTimeout(3000)
  expect(queries.filter((url) => /MARKETPLACE|JOBBOARD/.test(url))).toEqual([])
})

test('odd and outdated addresses', async ({ request }) => {
  const get = (path: string) => request.get(path, { maxRedirects: 0 })
  expect((await get('/citizen/1.5')).status()).toBe(404)
  expect((await get('/citizen/Infinity')).status()).toBe(404)
  const renamed = await get('/citizen/an-older-name-1')
  expect(renamed.status()).toBe(307)
  expect(renamed.headers().location).toBe('/citizen/1')
})
