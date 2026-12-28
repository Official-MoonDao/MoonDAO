import { expect, test } from '@playwright/test'

// Get MOONEY and Bridge, signed out. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/mooney-tools.spec.ts

const PAGES = [
  { path: '/get-mooney', title: 'Get MOONEY' },
  { path: '/bridge', title: 'Bridge to Arbitrum' },
]

for (const { path, title } of PAGES) {
  test(`${path} works signed out`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(
      page.getByRole('button', {
        name: path === '/get-mooney' ? 'Sign in to buy MOONEY' : 'Sign in to bridge',
      })
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Lock MOONEY' })).toHaveAttribute('href', '/lock')
    await expect(page.getByRole('link', { name: 'How voting works' })).toHaveAttribute(
      'href',
      '/governance'
    )
    // Wallet lookups run once the sign-in provider is ready.
    await page.waitForTimeout(4000)
    expect(errors.filter((message) => message.includes('wallet'))).toEqual([])
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}

test('nothing in the bridge box overlaps on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/bridge', { waitUntil: 'domcontentloaded' })
  const name = await page.getByText('MOONEY', { exact: true }).first().boundingBox()
  const picker = await page.getByTestId('bridge-token-select').boundingBox()
  expect(name && picker).toBeTruthy()
  const apart = picker!.x >= name!.x + name!.width || picker!.y >= name!.y + name!.height
  expect(apart).toBe(true)
})

test('the network menu stays on screen on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/get-mooney', { waitUntil: 'domcontentloaded' })
  const menu = page.locator('#network-selector-dropdown')
  await expect(async () => {
    if (!(await menu.isVisible())) await page.locator('#network-selector-dropdown-button').click()
    await expect(menu).toBeVisible({ timeout: 1000 })
  }).toPass()
  await expect(page.getByRole('button', { name: /^Network: / })).toHaveAttribute(
    'aria-expanded',
    'true'
  )
  const box = await menu.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(320)
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
})
