import { expect, test } from '@playwright/test'

// What a year as a Citizen gets you. Run against a dev server with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/join.spec.ts

test.describe('benefits page', () => {
  test('the first screen answers what you get, then offers the checkout', async ({ page }) => {
    await page.goto('/join', { waitUntil: 'load' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'What you get by becoming a Citizen.'
    )
    const glance = page.getByTestId('benefits-glance').getByRole('link')
    await expect(glance).toHaveCount(6)
    await expect(glance.filter({ hasText: 'Save money on the Marketplace' })).toHaveCount(1)
    for (const href of await glance.evaluateAll((all) => all.map((a) => a.getAttribute('href')))) {
      await expect(page.locator(href ?? 'missing')).toHaveCount(1)
    }
    for (const id of ['hero-cta', 'pitch-cta', 'frank-cta', 'offer-cta']) {
      await expect(page.getByTestId(id)).toHaveAttribute('href', '/citizen')
    }
  })

  test('a link to the vote question opens its answer', async ({ page }) => {
    await page.goto('/join#vote', { waitUntil: 'load' })
    const question = page.getByRole('button', { name: 'Does Citizenship give me a vote?' })
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(question).toBeInViewport()

    await page.goto('/join', { waitUntil: 'load' })
    await page.locator('a[href="#vote"]').click()
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(question).toBeInViewport()
  })

  test('old directory links still open the directory', async ({ page }) => {
    await page.goto('/join?tab=teams&page=2', { waitUntil: 'commit' })
    await expect(page).toHaveURL(/\/network\?tab=teams&page=2$/)
  })

  for (const width of [320, 390, 768, 1280]) {
    test(`never scrolls sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/join', { waitUntil: 'load' })
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  }
})
