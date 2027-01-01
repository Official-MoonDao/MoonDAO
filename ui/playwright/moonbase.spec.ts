import { expect, test, type Page } from '@playwright/test'

// `noglobe` leaves the 3D scene out: headless browsers have no graphics card. Everything the
// scene can open is in the panel too, which is what these check.
const open = async (page: Page, query = '') => {
  await page.goto(`/moonbase?noglobe=1${query}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('region', { name: 'Races and predictions' })).toBeVisible()
}
const team = (page: Page, id: string) => page.locator(`[data-team="${id}"]`)

const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

for (const [name, viewport] of [
  ['phone', PHONE],
  ['desktop', DESKTOP],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, isMobile: name === 'phone', hasTouch: name === 'phone' })

    test('starts with four questions and one thing to do', async ({ page }) => {
      await open(page)
      await expect(page.getByRole('heading', { level: 1, name: 'Moon Base Zero' })).toBeVisible()
      for (const question of [
        /Who lands next/,
        /Whose rover drives first/,
        /Who finds water ice first/,
        /Who works through the night first/,
      ]) {
        const row = page.getByRole('button', { name: question })
        await expect(row).toBeVisible()
        await expect(row).toBeInViewport({ ratio: 1 })
      }
      // Nothing asks for a prediction before there is something to predict.
      await expect(page.getByTestId('base-predict')).toHaveCount(0)
    })

    test('a race, a team, a prediction', async ({ page }) => {
      await open(page)
      await page.getByRole('button', { name: /Who lands next/ }).click()
      await expect(page.getByRole('heading', { level: 2, name: /Who lands next/ })).toBeVisible()
      await expect(page).toHaveURL(/race=shared-next-landing/)
      await expect(page.getByTestId('base-predict')).toHaveCount(0)

      const ghost = team(page, 'firefly-blue-ghost')
      await ghost.click()
      await expect(ghost).toHaveAttribute('aria-pressed', 'true')
      const predict = page.getByTestId('base-predict')
      await expect(predict).toHaveCount(1)
      await expect(predict).toHaveText('Predict Blue Ghost M2')
      await expect(predict).toBeInViewport({ ratio: 1 })

      // Changing your mind is one tap, and the same tap again takes it back.
      const griffin = team(page, 'astrobotic-griffin')
      await griffin.click()
      await expect(ghost).toHaveAttribute('aria-pressed', 'false')
      await expect(predict).toHaveText('Predict Griffin Mission One')
      await griffin.click()
      await expect(page.getByTestId('base-predict')).toHaveCount(0)
    })

    test('a race without a prize takes a free prediction', async ({ page }) => {
      await open(page, '&race=shared-night-shift')
      await expect(page.getByText('This prize is still being planned.')).toBeVisible()
      await page.locator('[data-team]').first().click()
      await page.getByTestId('base-predict').click()
      await expect(page.locator('[data-prize-dialog]')).toBeVisible()
      // Escape closes the window on top, and leaves the race open under it.
      await page.keyboard.press('Escape')
      await expect(page.locator('[data-prize-dialog]')).toHaveCount(0)
      await expect(page.getByTestId('base-predict')).toBeVisible()
    })

    test('walks along the teams and back out, one step at a time', async ({ page }) => {
      await open(page, '&race=shared-night-shift')
      const rows = page.locator('[data-team]')
      await expect(rows.first()).toBeVisible()
      const count = await rows.count()
      expect(count).toBeGreaterThan(2)
      await rows.first().click()
      await page.getByRole('button', { name: 'About it' }).click()
      await expect(page.getByText(`1 of ${count}`)).toBeVisible()
      const first = await page.getByRole('heading', { level: 2 }).innerText()
      await page.getByRole('button', { name: 'Next team' }).click()
      await expect(page.getByText(`2 of ${count}`)).toBeVisible()
      await expect(page.getByRole('heading', { level: 2 })).not.toHaveText(first)
      // The arrow keeps the keyboard, so the next step is the same key again.
      await expect(page.getByRole('button', { name: 'Next team' })).toBeFocused()

      await page.keyboard.press('Escape')
      await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true')
      await page.keyboard.press('Escape')
      await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'false')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('heading', { level: 1, name: 'Moon Base Zero' })).toBeVisible()
      await expect(page).not.toHaveURL(/race=/)
    })

    test('the tabs change the race in one tap', async ({ page }) => {
      await open(page, '&race=shared-next-landing')
      const tabs = page.getByRole('group', { name: 'Races' })
      await expect(tabs.getByRole('button', { name: 'Land' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      await tabs.getByRole('button', { name: 'Drive' }).click()
      await expect(
        page.getByRole('heading', { level: 2, name: /Whose rover drives first/ })
      ).toBeVisible()
      await expect(page).toHaveURL(/race=shared-first-tracks/)
      // Two quick taps end on the second one.
      await tabs.evaluate((group) => {
        const [land, , water] = group.querySelectorAll('button')
        land.click()
        water.click()
      })
      await expect(page).toHaveURL(/race=shared-ice/)
      await expect(
        page.getByRole('heading', { level: 2, name: /Who finds water ice first/ })
      ).toBeVisible()
      await tabs.getByRole('button', { name: 'More' }).click()
      await expect(page.getByRole('heading', { level: 2, name: 'More to explore' })).toBeVisible()
    })

    test('one company at a time never empties the list of races', async ({ page }) => {
      await open(page)
      await page.getByRole('button', { name: 'More to explore' }).click()
      const races = page.locator('ul').first().getByRole('button')
      const before = await races.count()
      expect(before).toBeGreaterThan(3)
      await page.getByLabel(/one company/).selectOption({ label: 'Blue Origin' })
      expect(await races.count()).toBe(before)
      await page.getByRole('button', { name: /Blue Moon MK1/ }).click()
      await expect(team(page, 'blue-origin-blue-moon-mk1')).toHaveAttribute('aria-pressed', 'true')
    })

    test('the panels can be put away', async ({ page }) => {
      await open(page, '&race=shared-next-landing')
      await page.getByRole('button', { name: 'Hide panels' }).click()
      await expect(page.getByRole('region', { name: 'Races and predictions' })).toBeHidden()
      await page.getByRole('button', { name: 'Show panels' }).click()
      await expect(page.getByRole('heading', { level: 2, name: /Who lands next/ })).toBeVisible()
      await page.getByRole('button', { name: 'Hide panels' }).click()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('heading', { level: 2, name: /Who lands next/ })).toBeVisible()
    })

    test('the year says what lands in it', async ({ page }) => {
      await open(page)
      const year = page.getByRole('slider', { name: 'Year' })
      await expect(year).toBeVisible()
      await year.focus()
      await page.keyboard.press('Home')
      await expect(year).toHaveAttribute('aria-valuetext', /^\d{4}\. (Landed|Planned): /)
      await expect(page).toHaveURL(/year=\d{4}/)
    })

    test('every control is big enough for a thumb', async ({ page }) => {
      for (const query of ['', '&race=shared-next-landing', '&race=shared-landing-pads']) {
        await open(page, query)
        const small = await page
          .getByRole('region', { name: 'Races and predictions' })
          .locator('button, summary, select, a')
          .evaluateAll((nodes) =>
            nodes
              // Links inside a sentence are as tall as the sentence.
              .filter((n) => !n.closest('p') && n.getBoundingClientRect().height > 0)
              .map((n) => ({
                label: n.textContent || n.getAttribute('aria-label'),
                height: Math.round(n.getBoundingClientRect().height),
              }))
              .filter(({ height }) => height < 44)
          )
        expect(small).toEqual([])
      }
    })
  })
}

test('a machine with its own address opens on itself, with its race one step back', async ({
  page,
}) => {
  await page.goto('/moonbase/firefly-blue-ghost?noglobe=1', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 2, name: 'Blue Ghost M2' })).toBeVisible()
  await page.getByRole('button', { name: 'All teams' }).click()
  await expect(page.getByRole('heading', { level: 2, name: /Who lands next/ })).toBeVisible()
  await expect(team(page, 'firefly-blue-ghost')).toHaveAttribute('aria-pressed', 'true')
})

// JBV5_TERMINAL_STORE_ADDRESS in const/config.ts, which holds what is in each prize.
const PRIZE_POOLS = '0xfe33b439ec53748c87dcedacb83f05add5014744'
test('a prize that cannot be read is left out, not shown as zero', async ({ page }) => {
  await page.route('**/api/rpc/**', async (route) => {
    const asked = route.request().postData() ?? ''
    if (!asked.toLowerCase().includes(PRIZE_POOLS)) return route.fallback()
    const error = { code: -32000, message: 'unavailable' }
    const answer = ({ id }: { id: number }) => ({ jsonrpc: '2.0', id, error })
    const calls = JSON.parse(asked)
    await route.fulfill({ json: Array.isArray(calls) ? calls.map(answer) : answer(calls) })
  })
  await open(page, '&race=shared-next-landing')
  const facts = page.locator('p').filter({ hasText: /^Touchdown ·/ })
  await expect(facts).toBeVisible()
  await page.waitForTimeout(5000)
  await expect(facts).not.toContainText('ETH')
})

test('without JavaScript the start is still there to read', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE })
  const page = await context.newPage()
  await page.goto('/moonbase', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Who lands next?')).toBeAttached()
  await context.close()
})

// Without 3D the base is a picture. Reduced motion asks for it on any computer.
test.describe('the picture before 3D', () => {
  const sizes = {
    phone: { width: 390, height: 844 },
    'phone on its side': { width: 844, height: 390 },
    'upright tablet': { width: 820, height: 1180 },
    desktop: { width: 1440, height: 900 },
  }
  for (const [name, viewport] of Object.entries(sizes)) {
    test(`${name}: shows the open race, clear of the panel`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize(viewport)
      await page.goto('/moonbase?race=shared-next-landing', { waitUntil: 'domcontentloaded' })
      const picture = page.locator('img[src*="next-landing"]')
      await expect(picture).toBeVisible()
      const start = page.getByRole('button', { name: 'Open in 3D' })
      await expect(start).toBeVisible()

      const sheet = viewport.width < 768
      const panel = page.getByRole('region', { name: 'Races and predictions' })
      await expect
        .poll(async () => {
          const [pic, box, button] = await Promise.all(
            [picture, panel, start].map((part) => part.boundingBox())
          )
          if (!pic || !box || !button) return 'not drawn'
          // The outermost team starts 8% in, and the picture is cut to fill its box.
          const shown = Math.min(1, pic.width / pic.height / (4 / 3))
          const team = pic.x + pic.width * ((0.08 - (1 - shown) / 2) / shown)
          if (team < (sheet ? 0 : box.x + box.width)) return 'a team is hidden'
          if (sheet && pic.y + pic.height < box.y) return 'a gap above the sheet'
          if (sheet ? button.y + button.height > box.y : button.x < box.x + box.width)
            return 'the button is under the panel'
          return 'clear'
        })
        .toBe('clear')
    })
  }
})
