import { expect, test } from '@playwright/test'

// Projects overview and Propose a project. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/project-system.spec.ts

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the overview shows its text and live projects', async ({ page }) => {
    await page.goto('/projects-overview', { waitUntil: 'domcontentloaded' })
    for (const name of [/Fund the work/, 'What we fund', 'How funding works', 'Active projects']) {
      const heading = page.getByRole('heading', { name })
      await expect(heading).toHaveCount(1)
      expect(
        await heading.evaluate((node) => {
          for (let el: Element | null = node; el; el = el.parentElement)
            if (getComputedStyle(el).opacity === '0') return 'hidden'
          return 'shown'
        })
      ).toBe('shown')
    }
    expect(
      await page.locator('main a[href^="/project/"], a[href^="/project/"]').count()
    ).toBeGreaterThan(0)
  })
})

test('a step someone chooses stays open', async ({ page }) => {
  await page.goto('/projects-overview', { waitUntil: 'domcontentloaded' })
  const step = page.getByRole('button', { name: /Present & vote/ })
  await step.scrollIntoViewIfNeeded()
  await expect(async () => {
    await step.click()
    await expect(step).toHaveAttribute('aria-current', 'step', { timeout: 500 })
  }).toPass()
  await page.waitForTimeout(9000)
  await expect(step).toHaveAttribute('aria-current', 'step')
})

test('a broken edit link is not a blank new proposal', async ({ page }) => {
  for (const id of ['abc', '1 OR 1=1', '99999999']) {
    const response = await page.goto(`/proposals?tokenId=${encodeURIComponent(id)}`, {
      waitUntil: 'domcontentloaded',
    })
    expect(response!.status()).toBe(404)
  }
})
