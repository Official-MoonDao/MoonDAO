import { expect, test } from '@playwright/test'

// Final Reports and Contributions, signed out. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/reports-contributions.spec.ts

const submission = {
  timestamp: '2026-12-20T00:00:00Z',
  walletAddress: '0x4ec31ae72b61165840b05dd83caa5f7b79cd8842',
  name: 'Ada',
  title: 'Rover talk',
  description: 'Spoke at a school.',
  links: 'example.com/talk',
  area: 'Outreach (e.g., talks)',
}

test('final report opens at the top, ready to choose a project', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 800 })
  await page.goto('/final-reports', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.toastui-editor-ww-container')).toBeVisible({ timeout: 60000 })
  // Focus would scroll a phone past the instructions and open its keyboard.
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(page).toHaveTitle(/Final Reports/)
  const project = page.getByRole('combobox', { name: 'Project' })
  expect(await project.locator('option').count()).toBeGreaterThan(1)
  await project.selectOption({ index: 1 })
  await expect(page.getByRole('heading', { name: / Final Report$/ })).toBeVisible()
})

test('contributions says when it cannot load, and recovers', async ({ page }) => {
  let down = true
  await page.route(/\/api\/contributions\/feed/, (route) =>
    down
      ? route.fulfill({ status: 500, json: {} })
      : route.fulfill({ json: { contributions: [submission] } })
  )
  await page.route(/\/api\/contributions\/matchup-standings/, (route) =>
    route.fulfill({ status: 500, json: {} })
  )
  await page.goto('/contributions', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText("The standings didn't load.")).toBeVisible()
  await page.getByRole('button', { name: 'All time', exact: true }).click()
  await expect(page.getByText("The submissions didn't load.")).toBeVisible()
  down = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByRole('button', { name: /^Ada/ }).click()
  await expect(page.getByRole('heading', { name: 'Rover talk' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'example.com' })).toHaveAttribute(
    'href',
    'https://example.com/talk'
  )
})

test('the submit page leads to each form', async ({ page }) => {
  await page.goto('/submit', { waitUntil: 'domcontentloaded' })
  const main = page.getByRole('main')
  for (const [name, href] of [
    ['Propose a project', '/proposals'],
    ['Submit work you’ve done', '/contributions'],
    ['Hand in a final report', '/final-reports'],
  ])
    await expect(main.getByRole('link', { name })).toHaveAttribute('href', href)
})
