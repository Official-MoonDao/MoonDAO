import { expect, Page, test } from '@playwright/test'

// Town Hall and Resources, signed out. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/townhall-resources.spec.ts

const call = (i: number) => ({
  id: String(i),
  title: `Call ${i}`,
  content: `<h2>Call ${i}</h2><p>Budget talk ${i}.</p>`,
  publishedAt: '2026-12-17T20:00:00Z',
  createdAt: '2026-12-18T00:00:00Z',
})

/** Seven calls, found by title. `down` answers every request with an error while it's true. */
async function mockCalls(page: Page, state = { down: false }) {
  await page.route(/\/api\/townhall\/summaries/, (route) => {
    if (state.down) return route.fulfill({ status: 500, json: {} })
    const query = new URL(route.request().url()).searchParams
    const offset = Number(query.get('offset'))
    const all = [7, 6, 5, 4, 3, 2, 1]
      .map(call)
      .filter(({ title }) => title.includes(query.get('search') ?? ''))
    return route.fulfill({
      json: {
        summaries: all.slice(offset, offset + Number(query.get('limit'))),
        total: all.length,
      },
    })
  })
  return state
}

/** Opens Town Hall as if the server couldn't reach the summaries. */
async function openFailed(page: Page) {
  await page.route(/\/townhall$/, async (route) => {
    const response = await route.fetch()
    const html = (await response.text()).replace(
      /(<script id="__NEXT_DATA__"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_, open, json, close) => {
        const data = JSON.parse(json)
        Object.assign(data.props.pageProps, { summaries: [], total: 0, failed: true })
        return open + JSON.stringify(data) + close
      }
    )
    return route.fulfill({ response, body: html })
  })
  await page.goto('/townhall', { waitUntil: 'domcontentloaded' })
}

test('past calls recover from a failed load, then page to the end', async ({ page }) => {
  const state = await mockCalls(page, { down: true })
  await openFailed(page)
  await expect(page.getByText("Past calls didn't load.")).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText("Past calls didn't load.")).toBeVisible()
  state.down = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('article')).toHaveCount(5)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.locator('article')).toHaveCount(7)
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0)
})

test('search finds, says when nothing matches, and clears', async ({ page }) => {
  await mockCalls(page)
  await openFailed(page)
  const search = page.getByRole('textbox', { name: 'Search past calls' })
  await search.fill('Call 2')
  await expect(page.getByText('1 call', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Call 2' }).click()
  await expect(page.getByText('Budget talk 2.')).toBeVisible()
  await search.fill('zebra')
  await expect(page.getByText('No calls mention “zebra”.')).toBeVisible()
  await page.locator('main, body').getByRole('button', { name: 'Clear search' }).last().click()
  await expect(search).toHaveValue('')
})

for (const path of ['/townhall', '/resources']) {
  test(`${path} fits a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}
