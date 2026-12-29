import { expect, test } from '@playwright/test'

// News, Updates and Press, signed out. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/news-press.spec.ts

test('news filters, searches and shows more', async ({ page }) => {
  await page.goto('/news', { waitUntil: 'domcontentloaded' })
  const rows = page.locator('main li:visible, body li:visible').filter({ has: page.locator('h3') })
  await expect(rows).toHaveCount(20)
  await expect(async () => {
    await page.getByRole('button', { name: 'Show more' }).click()
    await expect(rows).toHaveCount(40, { timeout: 1000 })
  }).toPass()
  await expect(rows.nth(20).locator('a')).toBeFocused()
  await page.getByRole('button', { name: 'Posts' }).click()
  await expect(page.getByRole('heading', { name: 'The Master Plan', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Newsletters' }).click()
  await expect(page.getByRole('heading', { name: 'The Master Plan', exact: true })).toHaveCount(0)
  const search = page.getByRole('textbox', { name: 'Search news' })
  await search.fill('static fire')
  await expect(page.getByRole('heading', { name: 'Static Fire and UFOs' })).toBeVisible()
  await search.fill('zzzz')
  await page.getByRole('button', { name: 'Show everything' }).click()
  await expect(rows).toHaveCount(20)
})

test('press keeps newsletter links on the site and opens the full lists', async ({ page }) => {
  await page.goto('/press', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('a[href*="news.moondao.com/posts/"]')).toHaveCount(0)
  const coverage = page.locator('#coverage')
  await expect(coverage.locator('a')).toHaveCount(8)
  await expect(async () => {
    await coverage.getByRole('button', { name: /Show all/ }).click({ timeout: 1000 })
  }).toPass()
  expect(await coverage.locator('a').count()).toBeGreaterThan(20)
  await expect(coverage.locator('a').nth(8)).toBeFocused()
})

for (const path of ['/news', '/updates']) {
  test(`${path} featured picture sits below the header`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    const featured = page.getByRole('heading', { level: 2 })
    await expect(featured).toBeVisible()
    const picture = featured.locator('xpath=ancestor::a[1]//img')
    await expect(picture).toBeVisible()
    const gap = await page.evaluate(() => {
      const header = document.querySelector('header')
      const img = document.querySelector('h2')?.closest('a')?.querySelector('img')
      if (!header || !img) return -1
      return img.getBoundingClientRect().top - header.getBoundingClientRect().bottom
    })
    expect(gap).toBeGreaterThanOrEqual(12)
  })
}

for (const path of ['/news', '/updates', '/press']) {
  test(`${path} fits a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    // The page clips what runs past its edge, so measure the controls themselves.
    const over = await page.evaluate(
      () =>
        Math.max(
          ...Array.from(
            document.querySelectorAll('header a, header button, h1, h2, h3, p, dd')
          ).map((el) => el.getBoundingClientRect().right)
        ) - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}
