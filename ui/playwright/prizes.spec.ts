import { expect, Page, test } from '@playwright/test'

// The prize pages (DePrize). Everything here works without reading the chain. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/prizes.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const PLANNED = '/deprize/shared-habitat'

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
}

function shared() {
  test('every prize page fits the screen and has one main heading', async ({ page }) => {
    for (const path of ['/deprize', PLANNED, '/deprize/how-it-works', '/deprize/no-such-prize']) {
      await open(page, path)
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(over, path).toBeLessThanOrEqual(0)
      // Clipping hides an overflow from the check above, so look at the headings too.
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('h1, h2, h3')]
          .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth)
          .map((el) => el.textContent)
      )
      expect(cut, path).toEqual([])
    }
  })

  test('the first block sits a little below the header artwork', async ({ page }) => {
    for (const path of ['/deprize', PLANNED, '/deprize/how-it-works']) {
      await open(page, path)
      const gap = await page.evaluate(() => {
        const header = document.querySelector('header')
        const first = header?.nextElementSibling?.firstElementChild
        if (!header || !first) return -1
        return first.getBoundingClientRect().top - header.getBoundingClientRect().bottom
      })
      expect(gap, path).toBeGreaterThanOrEqual(8)
    }
  })

  test('prize pages leave a few pixels between the site header and the hero', async ({ page }) => {
    for (const path of ['/deprize', PLANNED, '/deprize/how-it-works']) {
      await open(page, path)
      const gap = await page.evaluate(() => {
        const nav = [...document.querySelectorAll('nav')].find(
          (el) => el.getBoundingClientRect().height > 0
        )
        const hero = document.querySelector('header')
        if (!nav || !hero) return null
        return hero.getBoundingClientRect().top - nav.getBoundingClientRect().bottom
      })
      expect(gap, path).not.toBeNull()
      expect(gap!, path).toBeGreaterThanOrEqual(6)
      expect(gap!, path).toBeLessThanOrEqual(16)
    }
  })

  test('an address with no prize says so and leads back', async ({ page }) => {
    const response = await page.goto('/deprize/no-such-prize', { waitUntil: 'domcontentloaded' })
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('We can’t find that prize')
    await expect(page.getByRole('link', { name: 'See all prizes' })).toHaveAttribute(
      'href',
      /^\/deprize(\/arb)?$/
    )
  })

  test('search narrows the list and says when nothing matches', async ({ page }) => {
    await open(page, '/deprize')
    const search = page.getByRole('searchbox').or(page.getByPlaceholder('Search prizes or teams'))
    await expect(page.getByRole('heading', { name: 'Habitat', exact: true })).toBeVisible()
    // The box works once the page is interactive.
    await expect(async () => {
      await search.first().fill('fission')
      await expect(page.getByRole('heading', { name: 'Habitat', exact: true })).toHaveCount(0, {
        timeout: 1000,
      })
    }).toPass()
    await expect(page.getByRole('heading', { name: 'Fission', exact: true })).toBeVisible()
    await search.first().fill('zzzz')
    await expect(page.getByText(/no prizes/i).first()).toBeVisible()
  })

  test('a race with no market takes a free prediction', async ({ page }) => {
    await open(page, PLANNED)
    const pick = page.getByRole('button', { name: /^Predict NASA Moon Base as the winner/ })
    const dialog = page.getByRole('dialog', { name: 'Predict NASA Moon Base' })
    await expect(async () => {
      await pick.click()
      await expect(dialog).toBeVisible({ timeout: 1000 })
    }).toPass()

    // Escape closes it and puts the visitor back where they were.
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(pick).toBeFocused()

    // So does the keyboard.
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toHaveCount(0)
  })

  test('the guide does not promise money back', async ({ page }) => {
    await open(page, '/deprize/how-it-works')
    const question = page.getByText('What if nobody gets there?')
    await question.click()
    await expect(page.getByText('That can be less than you paid.')).toBeVisible()
    await expect(page.locator('main, body').first()).not.toContainText('bets are refund')
  })
}

test.describe('prize pages on a phone', () => {
  shared()
})

test.describe('prize pages on a desktop', () => {
  test.use(DESKTOP)
  shared()

  test('an example can be played again', async ({ page }) => {
    await open(page, '/deprize/how-it-works')
    const again = page.getByRole('button', { name: 'Play again' }).first()
    await expect(again).toBeVisible({ timeout: 20_000 })
    await again.click()
    await expect(page.getByText('A new market starts every team at even odds.')).toBeVisible()
  })
})
