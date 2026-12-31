import { expect, test } from '@playwright/test'

// The page starts a little below its header artwork, on every page that has one. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/header-spacing.spec.ts

const PAGES = [
  '/network',
  '/marketplace',
  '/jobs',
  '/projects',
  '/governance-proposals',
  '/launch',
  '/lock',
  '/get-mooney',
  '/bridge',
  '/mooney',
  '/roadmap',
]

for (const path of PAGES) {
  test(`${path} starts below its header`, async ({ page }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      const gap = await page.locator('header + div > :first-child').evaluate((first) => {
        const header = document.querySelector('header')!
        return first.getBoundingClientRect().top - header.getBoundingClientRect().bottom
      })
      expect(gap, `at ${width}px`).toBeGreaterThanOrEqual(16)
    }
  })
}
