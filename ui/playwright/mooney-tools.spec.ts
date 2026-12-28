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
        name: path === '/get-mooney' ? 'Sign In to Buy MOONEY' : 'Sign In to Bridge to Arbitrum',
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
