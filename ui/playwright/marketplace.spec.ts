import { expect, Page, test } from '@playwright/test'

// The marketplace. Needs a reachable Tableland gateway. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/marketplace.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const items = (page: Page) => page.locator('#marketplace-content article')

async function openMarketplace(page: Page, query = '') {
  await page.goto(`/marketplace${query}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: 'Marketplace' })).toBeVisible()
  await expect(items(page).first()).toBeVisible()
}

function shared() {
  test('an old page link still shows every item', async ({ page }) => {
    await openMarketplace(page)
    const count = await items(page).count()
    await openMarketplace(page, '?page=99')
    await expect(items(page)).toHaveCount(count)
  })

  test('filters by seller and recovers from an empty search', async ({ page }) => {
    await openMarketplace(page)
    const count = await items(page).count()
    const sellers = page.getByRole('combobox', { name: 'Seller' })
    const option = await sellers.locator('option').nth(1).textContent()
    await sellers.selectOption({ index: 1 })
    await expect(items(page)).toHaveCount(Number(option!.match(/\((\d+)\)$/)![1]))

    await page.getByRole('textbox', { name: 'Search items' }).fill('zzqxnothing')
    await expect(page.getByText('No items match "zzqxnothing".')).toBeVisible()
    await page.getByRole('button', { name: 'Show all items' }).click()
    await expect(items(page)).toHaveCount(count)
  })

  test('the photo opens the item and the seller has its own link', async ({ page }) => {
    await openMarketplace(page)
    const card = items(page).first()
    await expect(card.locator('a').nth(1)).toHaveAttribute('href', /^\/(team|project)/)
    const href = await card.locator('h2 a').getAttribute('href')
    const box = (await card.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.width / 2)
    await expect(page).toHaveURL(new RegExp(`${href}$`))
  })

  test('nothing overflows sideways', async ({ page }) => {
    await openMarketplace(page)
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}

test.describe('marketplace on a phone', shared)

test.describe('marketplace on a desktop', () => {
  test.use(DESKTOP)
  shared()
})

test.describe("an item's page", () => {
  test('shows the price and the way to buy on the first screen', async ({ page }) => {
    await openMarketplace(page)
    const href = await items(page).first().locator('h2 a').getAttribute('href')
    await page.goto(href!, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#listing-price')).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Buy now' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Buy now' })).toBeInViewport()
  })

  test('an ended sale has no way to buy', async ({ page }) => {
    // Tickets to a 2025 event.
    await page.goto('/marketplace/17', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('This item is no longer for sale.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Buy now' })).toHaveCount(0)
  })
})
