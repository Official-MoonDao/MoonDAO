import { expect, Page, test } from '@playwright/test'

// A project's page. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/project-page.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

// Finished in 2022: its proposal text was never stored, only links to it.
const OLD_PROJECT = '/project/28'
// A governance proposal, with a member vote and the most tabs.
const VOTED = '/project/271'

const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'domcontentloaded' })
const tab = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Show' }).getByRole('button', { name, exact: true })

function shared() {
  test('an old project leads to its report instead of an empty page', async ({ page }) => {
    await open(page, OLD_PROJECT)
    await expect(page.getByText('Completed', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Read the final report' })).toHaveAttribute(
      'href',
      /^https:\/\//
    )
  })

  test('every tab is in view', async ({ page }) => {
    await open(page, VOTED)
    const width = page.viewportSize()!.width
    for (const name of ['Proposal', 'Voting results', 'Team', 'Treasury']) {
      const box = await tab(page, name).boundingBox()
      expect(box!.x, name).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width, name).toBeLessThanOrEqual(width)
    }
    await expect(tab(page, 'Jobs')).toHaveCount(0)
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })

  test('the address keeps the tab', async ({ page }) => {
    await open(page, `${VOTED}?tab=results`)
    await expect(tab(page, 'Voting results')).toHaveAttribute('aria-pressed', 'true')
    await tab(page, 'Team').click()
    await expect(page).toHaveURL(/tab=team/)
    await tab(page, 'Proposal').click()
    await expect(page).not.toHaveURL(/tab=/)
  })
}

test.describe('phone', shared)

test.describe('desktop', () => {
  test.use(DESKTOP)
  shared()

  test("a stored report opens first, and says so when it can't load", async ({ page }) => {
    await page.route('https://ipfs.io/**', (route) =>
      route.fulfill({ status: 504, body: '<h1>Gateway timeout</h1>' })
    )
    await open(page, '/project/176')
    await expect(tab(page, 'Final report')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText("The final report didn't load.")).toBeVisible()
    await expect(page.getByText('Gateway timeout')).toHaveCount(0)
  })

  test("addresses that aren't a project are not found", async ({ page }) => {
    for (const path of ['/project/12abc', '/project/999999999', '/project/1.5']) {
      expect((await open(page, path))!.status(), path).toBe(404)
    }
  })
})
