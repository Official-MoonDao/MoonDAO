import { expect, test, type Page } from '@playwright/test'

// MOONEY and Roadmap. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/mooney-roadmap.spec.ts

async function headerGap(page: Page, visual: string) {
  return page.evaluate((selector) => {
    const header = document.querySelector('header')
    const target = document.querySelector(selector)
    if (!header || !target) return null
    return Math.round(target.getBoundingClientRect().top - header.getBoundingClientRect().bottom)
  }, visual)
}

test('MOONEY and Roadmap keep space under the header, and name the page above the title', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/mooney', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Voting token')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'MOONEY' })).toBeVisible()
  expect(await headerGap(page, '#how-it-works [role="img"]')).toBeGreaterThanOrEqual(48)

  await page.goto('/roadmap', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('How we help')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Roadmap' })).toBeVisible()
  expect(await headerGap(page, '#prizes img')).toBeGreaterThanOrEqual(20)
})

test('an official MOONEY address can be copied on a phone', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/mooney', { waitUntil: 'domcontentloaded' })
  const copy = page.getByRole('button', { name: 'Copy the Arbitrum address' })
  await copy.click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  await expect(page.getByText('Arbitrum address copied')).toBeAttached()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '0x1Fa56414549BdccBB09916f61f0A5827f779a85c'
  )
  // Back to "Copy" on its own, so the next copy is announced too.
  await expect(copy).toBeVisible({ timeout: 8000 })
  const box = await copy.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  await expect(page.getByText(/million MOONEY for Q\d 20\d\d/)).toBeVisible()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the roadmap can still be read', async ({ page }) => {
    await page.goto('/roadmap', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Night Shift prize' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'MoonDAO founded' })).toBeVisible()
  })
})
