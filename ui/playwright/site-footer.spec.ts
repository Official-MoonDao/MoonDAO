import { expect, Page, test } from '@playwright/test'

// The site-wide footer. Run against a dev server with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/site-footer.spec.ts

async function openFooter(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'load' })
  const footer = page.locator('#expanded-menu')
  await footer.scrollIntoViewIfNeeded()
  await expect(footer).toBeVisible()
  return footer
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`"Follow MoonDAO" has room before the icons at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const footer = await openFooter(page, '/governance')
    const label = await footer.getByRole('heading', { name: 'Follow MoonDAO' }).boundingBox()
    const firstIcon = await footer.getByRole('link', { name: 'X (Twitter)' }).boundingBox()
    expect(label && firstIcon).toBeTruthy()
    const stacked = firstIcon!.y >= label!.y + label!.height
    const gap = stacked
      ? firstIcon!.y - (label!.y + label!.height)
      : firstIcon!.x - (label!.x + label!.width)
    expect(gap).toBeGreaterThanOrEqual(12)
  })
}

test('footer shows one MoonDAO mark, every nav group, and the Moon horizon', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const footer = await openFooter(page, '/governance')
  await expect(footer.getByRole('link', { name: 'MoonDAO home' })).toHaveCount(1)
  await expect(footer.locator('img[src*="MoonDAO-Logo-White"]')).toHaveCount(0)
  for (const name of ['Network Directory', 'Projects', 'Governance', 'Missions', 'Learn']) {
    await expect(footer.getByRole('heading', { level: 3, name })).toBeVisible()
  }
  await expect(footer.locator('img[src*="moon-full"]')).toHaveCount(1)
})

test('the homepage footer leaves the Moon to the closing section', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const footer = await openFooter(page, '/')
  await expect(footer.locator('img[src*="moon-full"]')).toHaveCount(0)
})

test('footer links show a visible focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const footer = await openFooter(page, '/governance')
  const link = footer.getByRole('link', { name: 'Explore Projects' })
  await link.focus()
  const outline = await link.evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(outline).toBe('solid')
})
