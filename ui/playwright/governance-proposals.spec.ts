import { expect, Page, test } from '@playwright/test'

// The list of proposals. Needs a reachable Snapshot hub. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/governance-proposals.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const rows = (page: Page) => page.locator('#proposals-content li')

async function openProposals(page: Page) {
  await page.goto('/governance-proposals', { waitUntil: 'domcontentloaded' })
  await expect(rows(page).first()).toBeVisible()
}

function shared() {
  test('finds a proposal by number and recovers from an empty search', async ({ page }) => {
    await openProposals(page)
    const count = await rows(page).count()
    const search = page.getByRole('textbox', { name: 'Search by title or MDP number' })
    await search.fill('mdp204')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page)).toContainText('Project System v8')
    await search.fill('zzqxnothing')
    await page.getByRole('button', { name: 'Show all proposals' }).click()
    await expect(rows(page)).toHaveCount(count)
  })

  test('moves between pages, starting each at the top of the list', async ({ page }) => {
    await openProposals(page)
    const first = await rows(page).first().textContent()
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(rows(page).first()).not.toHaveText(first!)
    await expect(rows(page).first()).toBeInViewport()
  })

  test('nothing overflows sideways', async ({ page }) => {
    await openProposals(page)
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
