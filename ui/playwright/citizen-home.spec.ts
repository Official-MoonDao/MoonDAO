import { expect, Page, test } from '@playwright/test'

// The citizen-first homepage. Run against a dev server with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/citizen-home.spec.ts

const DESKTOP = { width: 1440, height: 900 }
const DESKTOP_DEVICE = { viewport: DESKTOP, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }

async function openHome(page: Page) {
  await page.goto('/', { waitUntil: 'load' })
  await expect(
    page.getByRole('heading', { level: 1, name: 'Your first step to the Moon.' })
  ).toBeVisible()
}

async function scrollToElement(page: Page, selector: string, offset = 0) {
  await page.evaluate(
    ({ selector, offset }) => {
      const el = document.querySelector(selector)
      if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + offset)
    },
    { selector, offset }
  )
}

test.describe('citizen homepage', () => {
  test.use(DESKTOP_DEVICE)

  test('hero sells citizenship with one clear action and no price', async ({ page }) => {
    await openHome(page)
    const cta = page.getByTestId('hero-cta')
    await expect(cta).toHaveText(/Become a Citizen/)
    await expect(cta).toHaveAttribute('href', '/citizen')
    await expect(page.locator('[data-cta-location="hero"]')).not.toContainText(/\$\d|auto-renew/)
  })

  test('the base appears with the mission as you scroll the hero', async ({ page }) => {
    await openHome(page)
    const mission = page.getByRole('heading', { name: /This time, to stay/ })
    await expect(mission).toBeHidden()
    await page.evaluate(() => window.scrollTo(0, window.innerHeight))
    await expect(mission).toBeVisible()
    const block = page.getByTestId('hero-mission')
    await expect(block).toHaveCSS('opacity', '1')
    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.25))
    await expect(block).toHaveCSS('opacity', '1')
    await expect(page.getByTestId('hero-base')).toHaveCSS('opacity', '1')
  })

  test('every join action leads to the citizen checkout', async ({ page }) => {
    await openHome(page)
    for (const id of ['hero-cta', 'offer-cta', 'close-cta']) {
      await expect(page.getByTestId(id)).toHaveAttribute('href', '/citizen')
    }
    // Held back from the accessibility tree until the last beat of the base timeline.
    await expect(page.locator('a', { hasText: 'Add the next piece' }).first()).toHaveAttribute(
      'href',
      '/citizen'
    )
  })

  test('sections carry analytics locations for join clicks', async ({ page }) => {
    await openHome(page)
    for (const location of ['hero', 'base', 'benefits', 'frank', 'offer', 'close']) {
      await expect(page.locator(`[data-cta-location="${location}"]`)).toHaveCount(1)
    }
  })

  test('the base timeline advances through the years as you scroll', async ({ page }) => {
    await openHome(page)
    const track = '[data-cta-location="base"] > div:last-child'
    await scrollToElement(page, track, 10)
    await expect(page.locator('[data-active="true"]', { hasText: /^2021$/ })).toBeVisible()

    const trackHeight = await page.evaluate(
      (sel) => document.querySelector(sel)?.getBoundingClientRect().height ?? 0,
      track
    )
    await scrollToElement(page, track, trackHeight * 0.5)
    await expect(page.locator('[data-active="true"]', { hasText: /^202[3-5]$/ })).toBeVisible()

    await scrollToElement(page, track, trackHeight - DESKTOP.height - 10)
    await expect(page.locator('[data-active="true"]', { hasText: /^Next$/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Add the next piece' })).toBeVisible()
  })

  test('the film opens in a dialog and closes with Escape', async ({ page }) => {
    await openHome(page)
    await page.getByTestId('hero-film').click()
    const dialog = page.getByRole('dialog', { name: 'What is MoonDAO?' })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })

  test('FAQ answers open by click and by keyboard', async ({ page }) => {
    await openHome(page)
    const question = page.getByRole('button', { name: 'Will I go to space?' })
    await question.scrollIntoViewIfNeeded()
    await expect(question).toHaveAttribute('aria-expanded', 'false')
    await question.click()
    await expect(question).toHaveAttribute('aria-expanded', 'true')
    await expect(
      page
        .getByRole('region', { name: 'Will I go to space?' })
        .getByText(/does not include a flight/)
    ).toBeVisible()

    const renew = page.getByRole('button', { name: 'Does it renew automatically?' })
    await renew.focus()
    await page.keyboard.press('Enter')
    await expect(renew).toHaveAttribute('aria-expanded', 'true')
    await expect(question).toHaveAttribute('aria-expanded', 'false')
  })

  test('benefit links point at the right places', async ({ page }) => {
    await openHome(page)
    await expect(page.getByRole('link', { name: 'See funded projects' })).toHaveAttribute(
      'href',
      '/projects'
    )
    await expect(page.getByRole('link', { name: 'How contributions work' })).toHaveAttribute(
      'href',
      '/contributions'
    )
    await expect(page.getByRole('link', { name: 'How the seat is chosen' })).toHaveAttribute(
      'href',
      '/frank'
    )
    await expect(page.getByRole('link', { name: /Touchdown/ })).toHaveAttribute(
      'href',
      '/deprize/arb/1'
    )
    await expect(page.getByRole('link', { name: /First Tracks/ })).toHaveAttribute(
      'href',
      '/deprize/arb/2'
    )
    await expect(page.getByRole('link', { name: /Water Ice/ })).toHaveAttribute(
      'href',
      '/deprize/arb/3'
    )
    await expect(page.getByRole('link', { name: /Marketplace prices/ })).toHaveAttribute(
      'href',
      '/marketplace'
    )
  })

  test('the funding cycle and earn-back comparison show real figures', async ({ page }) => {
    await openHome(page)
    await expect(page.getByTestId('funding-cycle')).toContainText(/\$[\d,]+/)
    await expect(page.getByTestId('funding-cycle')).toContainText('Members vote')
    await expect(page.getByTestId('earn-back')).toContainText('$117')
    await expect(page.getByTestId('earn-back')).toContainText('A year of citizenship')
  })

  test('keyboard users can reach the main action', async ({ page }) => {
    await openHome(page)
    let reached = false
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press('Tab')
      reached = await page.evaluate(
        () => document.activeElement?.getAttribute('data-testid') === 'hero-cta'
      )
    }
    expect(reached).toBe(true)
  })

  test('loads without page errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await openHome(page)
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
        window.scrollTo(0, y)
        await new Promise((r) => setTimeout(r, 30))
      }
    })
    expect(errors).toEqual([])
  })
})

test.describe('citizen homepage, reduced motion', () => {
  test.use(DESKTOP_DEVICE)

  test('shows every milestone as a plain list and the mission without pinning', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)
    await expect(page.locator('html')).not.toHaveClass(/ch-pin/)
    await expect(
      page.getByRole('heading', { name: "We're going back to the Moon. This time, to stay." })
    ).toBeVisible()
    for (const year of ['2021', '2022', '2023', '2024', '2025', '2026', 'Next']) {
      const item = page.locator('[data-cta-location="base"] li', { hasText: year }).first()
      await item.scrollIntoViewIfNeeded()
      await expect(item).toBeVisible()
    }
  })
})

for (const viewport of [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`no horizontal overflow at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openHome(page)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}
