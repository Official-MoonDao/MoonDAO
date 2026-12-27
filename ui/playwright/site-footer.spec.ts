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

test('phones fold each link group behind its heading', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const footer = await openFooter(page, '/governance')
  const toggle = footer.getByRole('button', { name: 'Projects' })
  const link = footer.getByRole('link', { name: 'Explore Projects' })
  await expect(link).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(link).toBeVisible()
  const box = await footer.boundingBox()
  expect(box!.height).toBeLessThan(1000)
})

test('every social account is one tap away', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const footer = await openFooter(page, '/governance')
  const icons = footer.getByRole('list', { name: 'Follow MoonDAO' }).getByRole('link')
  await expect(icons).toHaveCount(7)
  for (const icon of await icons.all()) {
    const box = await icon.boundingBox()
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(40)
  }
})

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

test('homepage footer links are not repeated and support has one entry', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const footer = await openFooter(page, '/')
  for (const name of ['Submit a Ticket', 'Trade $MOONEY', 'Newsletter']) {
    await expect(footer.getByRole('link', { name, exact: true })).toHaveCount(0)
  }
  await expect(footer.getByRole('link', { name: 'Documentation' })).toHaveCount(1)
  await expect(footer.getByRole('link', { name: 'Report a bug on GitHub' })).toHaveCount(1)
  await expect(footer.getByRole('link', { name: 'Your Privacy Choices' })).toHaveAttribute(
    'href',
    '/privacy-choices'
  )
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
