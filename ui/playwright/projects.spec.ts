import { expect, Page, test } from '@playwright/test'

// The projects list. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/projects.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const tab = (page: Page, name: string) =>
  page.locator('#projects-tabs').getByRole('button', { name: new RegExp(`^${name}`) })

async function open(page: Page, query = '') {
  await page.goto(`/projects${query}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
}

function shared() {
  test('the number on a tab is the number in its list', async ({ page }) => {
    await open(page, '?tab=active')
    await expect(tab(page, 'Active')).toHaveAttribute('aria-pressed', 'true')
    const count = Number((await tab(page, 'Active').textContent())!.replace(/\D/g, ''))
    await expect(page.locator('#projects-container li')).toHaveCount(count)

    await tab(page, 'Past').click()
    const past = (await tab(page, 'Past').textContent())!.replace(/\D/g, '')
    await expect(page.getByLabel('Outcome').locator('option').first()).toHaveText(
      `Completed (${past})`
    )
  })

  test('the funding steps name each phase', async ({ page }) => {
    await open(page)
    const steps = page.getByRole('list', { name: 'How a project is funded' })
    await expect(page.getByRole('heading', { name: 'How projects get funded' })).toBeVisible()
    await expect(steps.getByRole('listitem')).toHaveCount(6)
    await expect(steps.getByRole('listitem').nth(0)).toContainText('Submit')
    await expect(steps.getByRole('listitem').nth(0)).toContainText('Proposal')
    await expect(steps.getByRole('listitem').nth(5)).toContainText('Retroactive')
    await expect(steps.getByRole('listitem').nth(5)).toContainText('Rewards')
  })

  test('every tab fits, and nothing overflows sideways', async ({ page }) => {
    await open(page)
    for (const name of ['Proposed', 'Active', 'Rewards', 'Past']) {
      await tab(page, name).click()
      await expect(tab(page, name)).toHaveAttribute('aria-pressed', 'true')
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(over, name).toBeLessThanOrEqual(0)
      const cut = await tab(page, name).evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, name).toBeLessThanOrEqual(0)
    }
  })

  test('Back from a project returns to the same tab', async ({ page }) => {
    await open(page)
    await tab(page, 'Past').click()
    await expect(page).toHaveURL(/tab=past/)
    await page.goto('/projects-overview', { waitUntil: 'domcontentloaded' })
    await page.goBack({ waitUntil: 'domcontentloaded' })
    await expect(tab(page, 'Past')).toHaveAttribute('aria-pressed', 'true')
  })

  test('past projects can be searched and narrowed to a quarter', async ({ page }) => {
    await open(page, '?tab=past')
    await page.getByLabel('Search by name or MDP number').fill('mdp-238')
    await expect(page.getByRole('listitem').filter({ hasText: 'MDP-' })).toHaveCount(1)
    await page.getByLabel('Search by name or MDP number').fill('no such project')
    await page.getByRole('button', { name: 'Show all' }).click()
    await page.getByLabel('Quarter').selectOption({ index: 1 })
    await expect(page.getByRole('link', { name: /rewards audit$/ })).toBeVisible()
    await page.getByLabel('Outcome').selectOption('not-approved')
    await expect(page.getByText(/^MDP-\d+, not approved$/).first()).toBeVisible()
  })

  test('an audit opens per project, and its votes add up to the result', async ({ page }) => {
    await page.goto('/projects/audit?quarter=2&year=2026', { waitUntil: 'domcontentloaded' })
    const winner = page.getByRole('button', { name: /^1 / })
    await expect(winner).toContainText('Approved', { timeout: 30_000 })
    const share = (await winner.textContent())!.match(/\d+\.\d\d%/)![0]
    await winner.click()
    await expect(winner).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText(/^That adds up to/)).toContainText(`it gives ${share}`)

    await page.getByLabel('Quarter').selectOption('Q3 2026')
    await expect(page).toHaveURL(/quarter=3&year=2026/)
    await expect(page.getByRole('heading', { name: 'Q3 2026 results' })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('a rewards audit shows amounts only where they are on record', async ({ page }) => {
    const amounts = page.getByText('Shared by the projects', { exact: true })
    await page.goto('/projects/retro-audit?quarter=2&year=2026', { waitUntil: 'domcontentloaded' })
    await expect(amounts).toBeVisible({ timeout: 30_000 })
    await page.goto('/projects/retro-audit?quarter=4&year=2025', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText(/not on record here/)).toBeVisible({ timeout: 30_000 })
    await expect(amounts).toHaveCount(0)
  })
}

test.describe('phone', () => {
  shared()

  test('the first project is on the first screen', async ({ page }) => {
    await open(page, '?tab=active')
    const box = await page.locator('#projects-container li').first().boundingBox()
    expect(box!.y).toBeLessThan(page.viewportSize()!.height * 0.75)
  })
})

test.describe('desktop', () => {
  test.use(DESKTOP)
  shared()
})
