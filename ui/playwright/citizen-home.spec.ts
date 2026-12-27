import { expect, Page, test } from '@playwright/test'

// The citizen-first homepage. Run against a dev server with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/citizen-home.spec.ts

const DESKTOP = { width: 1440, height: 900 }
const DESKTOP_DEVICE = { viewport: DESKTOP, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }

// With a free month wallet configured, the link also carries that Citizen's invite.
const CITIZEN_CHECKOUT = /^\/citizen(\?invite=ref-0x[0-9a-fA-F]{40})?$/

async function openHome(page: Page) {
  await page.goto('/', { waitUntil: 'load' })
  await expect(
    page.getByRole('heading', { level: 1, name: 'The space program you can join.' })
  ).toBeVisible()
}

test.describe('citizen homepage', () => {
  test.use(DESKTOP_DEVICE)

  test('hero sells citizenship with one clear action and no price', async ({ page }) => {
    await openHome(page)
    const cta = page.getByTestId('hero-cta')
    await expect(cta).toHaveText(/Become a Citizen|Start Your Free Month/)
    await expect(cta).toHaveAttribute('href', CITIZEN_CHECKOUT)
    await expect(page.locator('[data-cta-location="hero"]')).not.toContainText(/\$\d|auto-renew/)
  })

  test('the hero flies down to the base once and stays there', async ({ page }) => {
    await openHome(page)
    const scene = page.getByTestId('hero-scene')
    await expect(scene).toHaveAttribute('data-phase', 'landed', { timeout: 20_000 })
    await expect(scene.getByRole('img', { name: /lunar base/ })).toBeVisible()
  })

  test('the free month is offered beside the main action and explained', async ({ page }) => {
    await openHome(page)
    for (const location of ['hero', 'offer', 'close']) {
      await expect(page.locator(`[data-cta-location="${location}"]`)).toContainText(
        /first month is free|30 days free/
      )
    }
    await expect(page.getByRole('button', { name: 'How does the free month work?' })).toBeVisible()
  })

  test('every join action leads to the citizen checkout', async ({ page }) => {
    await openHome(page)
    for (const id of ['hero-cta', 'offer-cta', 'close-cta']) {
      await expect(page.getByTestId(id)).toHaveAttribute('href', CITIZEN_CHECKOUT)
    }
  })

  test('sections carry analytics locations for join clicks', async ({ page }) => {
    await openHome(page)
    for (const location of ['hero', 'benefits', 'frank', 'moonbase', 'offer', 'close']) {
      await expect(page.locator(`[data-cta-location="${location}"]`)).toHaveCount(1)
    }
  })

  test('each race can be explored before leaving the page', async ({ page }) => {
    await openHome(page)
    const explorer = page.getByTestId('race-explorer')
    await explorer.scrollIntoViewIfNeeded()
    const forecast = page.getByTestId('race-cta')
    await expect(forecast).toHaveAttribute('href', '/deprize/arb/1#deprize-forecast')

    const griffin = explorer.getByRole('button', { name: /Griffin/ })
    await griffin.click()
    await expect(griffin).toHaveAttribute('aria-pressed', 'true')
    await expect(explorer.getByRole('img', { name: /Griffin/ })).toHaveAttribute(
      'data-shown',
      'true'
    )

    await explorer.getByRole('tab', { name: 'Touchdown' }).press('ArrowRight')
    await expect(explorer.getByRole('tab', { name: 'First Tracks' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await expect(forecast).toHaveAttribute('href', '/deprize/arb/2#deprize-forecast')
    await explorer.getByRole('tab', { name: 'Water Ice' }).click()
    await expect(forecast).toHaveAttribute('href', '/deprize/arb/3#deprize-forecast')
    await expect(page.getByTestId('moonbase-link')).toHaveAttribute('href', '/moonbase')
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
    await expect(page.getByRole('link', { name: /Marketplace prices/ })).toHaveAttribute(
      'href',
      '/marketplace'
    )
  })

  test('the funding cycle, Citizen quote and rewards show real figures', async ({ page }) => {
    await openHome(page)
    await expect(page.getByTestId('funding-cycle')).toContainText(/\$[\d,]+/)
    await expect(page.getByTestId('funding-cycle')).toContainText('Members vote')
    await expect(page.getByTestId('earn-back')).toContainText('$117')
    await expect(page.getByTestId('earn-back')).toContainText('Some of the work people sent in')
    await expect(page.getByTestId('citizen-quote')).toContainText('Anastasia Stepanova')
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

  test('shows the base without the flight', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)
    await expect(page.locator('html')).not.toHaveClass(/ch-motion/)
    const scene = page.getByTestId('hero-scene')
    await expect(scene).toHaveAttribute('data-phase', 'landed')
    await expect(scene.getByRole('img', { name: /lunar base/ })).toBeVisible()
    await expect(scene.locator('video')).toBeHidden()
    await expect(scene.locator('video')).not.toHaveAttribute('src', /./)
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
