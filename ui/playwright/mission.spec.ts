import { expect, Page, test } from '@playwright/test'

// A mission page. Uses the built-in test mission, so it needs no chain. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/mission.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const tab = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Mission details' }).getByRole('button', { name })

async function open(page: Page, query = '') {
  await page.goto(`/mission/dummy?stage=1${query}`, { waitUntil: 'domcontentloaded' })
  await expect(tab(page, 'About')).toBeVisible()
}

function shared() {
  test('says what the mission is, once', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dummy Mission')
    await expect(page.getByText('14-day refund window configured').first()).toBeVisible()
  })

  test('the address and the open tab always agree', async ({ page }) => {
    await open(page)
    await expect(tab(page, 'About')).toHaveAttribute('aria-pressed', 'true')

    await tab(page, 'Token').click()
    await expect(page).toHaveURL(/tab=tokenomics/)
    await expect(page.getByRole('heading', { name: 'Who gets the tokens' })).toBeVisible()

    await page.goBack()
    await expect(tab(page, 'About')).toHaveAttribute('aria-pressed', 'true')

    // An old or mistyped tab opens the story instead of an empty page.
    await open(page, '&tab=nonsense')
    await expect(tab(page, 'About')).toHaveAttribute('aria-pressed', 'true')
  })

  test('the page starts a little below the header artwork', async ({ page }) => {
    await open(page)
    const gap = () =>
      page.evaluate(() => {
        const header = document.querySelector('main header')
        const first = header?.nextElementSibling?.querySelector('button, input, form')
        if (!header || !first) return -1
        return first.getBoundingClientRect().top - header.getBoundingClientRect().bottom
      })
    await expect.poll(gap).toBeGreaterThanOrEqual(16)
  })

  test('nothing runs off the side on any tab', async ({ page }) => {
    await open(page)
    for (const name of ['About', 'Activity', 'Token']) {
      await tab(page, name).click()
      await expect(tab(page, name)).toHaveAttribute('aria-pressed', 'true')
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(over, name).toBeLessThanOrEqual(0)
      const cut = await tab(page, name).evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, name).toBeLessThanOrEqual(0)
    }
  })

  test('a mission that missed its goal offers refunds, not contributions', async ({ page }) => {
    await page.goto('/mission/dummy?stage=3', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Refunds open')).toBeVisible()
    await expect(page.locator('#usd-contribution-input')).toHaveCount(0)
    await expect(page.locator('#open-contribute-modal')).toHaveCount(0)
  })
}

test.describe('mission page on a phone', () => {
  shared()

  test('an address that is not a mission number is not found', async ({ request }) => {
    for (const id of ['1.5', '1e1', '-1', 'abc']) {
      expect((await request.get(`/mission/${id}`)).status(), id).toBe(404)
    }
  })
})

test.describe('mission page on a desktop', () => {
  test.use(DESKTOP)
  shared()
})
