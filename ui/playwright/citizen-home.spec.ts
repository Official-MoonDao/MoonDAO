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

  test('hero sells citizenship with one clear action and its real price', async ({ page }) => {
    await openHome(page)
    const cta = page.getByTestId('hero-cta')
    await expect(cta).toHaveText(/Become a Citizen/)
    // Newcomers see what they get before the checkout.
    await expect(cta).toHaveAttribute('href', '/join')
    // With no live quote it names the terms alone, never a made-up dollar figure.
    await expect(page.getByTestId('hero-price')).toHaveText(
      /^(About \$\d+ for 12 months|[\d.]+ ETH for 12 months|One payment, 12 months)\. Never renews by itself\.$/
    )
  })

  test('the slogan leads the hero', async ({ page }) => {
    await openHome(page)
    await expect(
      page.locator('[data-cta-location="hero"]').getByText("The Internet's Space Program")
    ).toBeVisible()
  })

  test('the Moon base builds itself one step at a time once in view', async ({ page }) => {
    await openHome(page)
    const base = page.getByTestId('moon-base')
    await expect(base).toHaveAttribute('data-step', '1')
    await scrollToElement(page, '[data-testid="moon-base"]')
    await expect(page.getByRole('heading', { name: /This time, to stay/ })).toBeVisible()
    await expect(base).toHaveAttribute('data-step', '5', { timeout: 60000 })
    await expect(page.getByRole('heading', { name: 'Then people stay.' })).toBeVisible()
  })

  test('choosing a step takes over from the animation', async ({ page }) => {
    await openHome(page)
    await scrollToElement(page, '[data-testid="moon-base"]')
    const first = page.getByRole('button', { name: /^Land/ })
    await page.getByRole('button', { name: /^Stay/ }).click()
    await first.click()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(6000)
    await expect(page.getByTestId('moon-base')).toHaveAttribute('data-step', '1')
  })

  test('the path to the Moon base is lit up to the chosen step', async ({ page }) => {
    await openHome(page)
    await scrollToElement(page, '[data-testid="moon-base"]')
    const stops = page.getByRole('group', { name: 'Steps to a Moon base' }).getByRole('button')
    await stops.nth(2).click()
    await expect(stops.nth(2)).toHaveAttribute('aria-pressed', 'true')
    for (const [i, lit] of [1, 1, 0, 0].entries()) {
      // The gold part of the line from this stop to the next.
      await expect
        .poll(() =>
          stops.nth(i).evaluate((stop) => {
            const { transform } = getComputedStyle(stop, '::after')
            return transform === 'none' ? 1 : new DOMMatrix(transform).a
          })
        )
        .toBe(lit)
    }
    for (const box of await stops.evaluateAll((all) =>
      all.map((stop) => stop.getBoundingClientRect().toJSON())
    )) {
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
  })

  test('every join action after the hero leads to the citizen checkout', async ({ page }) => {
    await openHome(page)
    for (const id of ['achievements-cta', 'frank-cta', 'offer-cta', 'close-cta']) {
      await expect(page.getByTestId(id)).toHaveAttribute('href', '/citizen')
    }
  })

  test('sections carry analytics locations for join clicks', async ({ page }) => {
    await openHome(page)
    for (const location of [
      'hero',
      'moon-base',
      'achievements',
      'benefits',
      'frank',
      'offer',
      'close',
    ]) {
      await expect(page.locator(`[data-cta-location="${location}"]`)).toHaveCount(1)
    }
  })

  test('the page runs from the mission to proof, then how to take part', async ({ page }) => {
    await openHome(page)
    const order = await page
      .locator('section[data-cta-location]')
      .evaluateAll((all) => all.map((section) => section.getAttribute('data-cta-location')))
    const story = ['hero', 'moon-base', 'achievements', 'frank', 'benefits', 'offer', 'why-dao']
    expect(order.filter((location) => story.includes(location ?? ''))).toEqual(story)
  })

  test('the track record leads with the two people who flew', async ({ page }) => {
    await openHome(page)
    const crew = page.getByTestId('crew-flights')
    await crew.scrollIntoViewIfNeeded()
    await expect(crew.getByRole('heading', { name: 'We sent two people to space.' })).toBeVisible()
    await expect(crew).toContainText('107')
    await expect(page.getByTestId('earlier-steps').getByRole('listitem')).toHaveCount(2)
    const ground = page.getByTestId('ground-record')
    await ground.scrollIntoViewIfNeeded()
    for (const figure of ['$8M', '100+', '40M+', '272']) {
      await expect(ground).toContainText(figure)
    }
  })

  test('one click plays the film with sound, and Escape closes it', async ({ page }) => {
    await openHome(page)
    await page.getByTestId('hero-film').click()
    const dialog = page.getByRole('dialog', { name: 'What is MoonDAO?' })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /autoplay=1&muted=0/)
    await expect(dialog.locator('video')).toHaveCount(0)
    await expect(dialog.getByRole('button')).toHaveCount(1)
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
    await expect(page.getByRole('link', { name: 'How the seat is chosen' })).toHaveAttribute(
      'href',
      '/updates/frank-white-seat-to-near-space#how-the-community-picks-franks-seatmate'
    )
    await expect(page.getByRole('link', { name: 'Back the flight' })).toHaveAttribute(
      'href',
      '/mission/4'
    )
  })

  test('funded projects, guests and Citizens are shown by name', async ({ page }) => {
    await openHome(page)
    const built = page.getByTestId('built')
    await expect(built.getByRole('heading', { name: 'Projects our members funded.' })).toBeVisible()
    await expect(built.getByRole('article')).toHaveCount(2)
    await expect(built).toContainText('Lakshmi')

    const guests = page.getByTestId('town-hall-guests')
    await expect(guests.getByRole('listitem')).toHaveCount(6)
    await expect(guests).toContainText('Charlie Duke')

    const voices = page.getByTestId('voices')
    await expect(voices.getByRole('listitem')).toHaveCount(3)
    await expect(voices).toContainText('Rachel Williams')
  })

  test('organizations see what a Team can do and who is here', async ({ page }) => {
    await openHome(page)
    const team = page.getByTestId('organizations')
    await expect(team.getByRole('link', { name: 'Create your Team' })).toHaveAttribute(
      'href',
      '/team'
    )
    await expect(team.getByRole('link', { name: /Raise on the Launchpad/ })).toHaveAttribute(
      'href',
      '/launch'
    )
    await expect(team.getByRole('img', { name: 'Intuitive Machines' })).toHaveCount(1)
  })

  test('the second flyer speaks for himself, and the community is pictured', async ({ page }) => {
    await openHome(page)
    const quote = page.getByTestId('flyer-quote')
    await quote.scrollIntoViewIfNeeded()
    await expect(quote).toContainText('found my path to space through MoonDAO')
    await expect(quote).toContainText('Dr. Eiman Jahangir')
    await expect(page.getByRole('img', { name: /hold a MoonDAO flag/ })).toHaveCount(1)
  })

  test('Frank is introduced by what he named and what was raised', async ({ page }) => {
    await openHome(page)
    const frank = page.locator('[data-cta-location="frank"]')
    await expect(frank).toContainText('Overview Effect')
    await expect(frank).toContainText(/there are only \d{3,} of us/)
    await expect(frank).toContainText('$170K+ raised')
    await expect(frank.getByRole('img', { name: 'Frank White' })).toHaveCount(1)
  })

  test('the funding block leads to joining', async ({ page }) => {
    await openHome(page)
    await expect(page.getByTestId('pitch-cta')).toHaveText(/^Join and pitch/)
    await expect(page.getByTestId('pitch-cta')).toHaveAttribute('href', '/citizen')
  })

  test('press logos open their articles in a new tab', async ({ page }) => {
    await openHome(page)
    const press = page.getByTestId('press')
    await expect(press.getByRole('img')).toHaveCount(5)
    for (const [outlet, host] of [
      ['Space.com', 'space.com'],
      ['Forbes', 'forbes.com'],
      ['CNET', 'cnet.com'],
      ['VICE', 'vice.com'],
      ['Houston Chronicle', 'houstonchronicle.com'],
    ]) {
      const link = press.getByRole('link', { name: outlet })
      await expect(link).toHaveAttribute(
        'href',
        new RegExp(`^https://www\\.${host}/.+moon|^https://www\\.${host}/.+blockchain`)
      )
      await expect(link).toHaveAttribute('target', '_blank')
    }
  })

  test('few links lead away before the offer', async ({ page }) => {
    await openHome(page)
    // Press articles open in a new tab, so they do not count.
    const sections = page.locator('section:not(#become-a-citizen):not([data-testid="press"])')
    const away = await sections.evaluateAll((sections) => {
      const offer = document.querySelector('#become-a-citizen')!
      const before = sections.filter(
        (section) => section.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING
      )
      const hrefs = before.flatMap((section) =>
        // The Moon base has a link per step and shows one at a time.
        Array.from(section.querySelectorAll('a'))
          .filter((link) => link.checkVisibility({ visibilityProperty: true }))
          .map((link) => link.getAttribute('href'))
      )
      return Array.from(new Set(hrefs)).filter((href) => href !== '/citizen')
    })
    expect(away.length).toBeLessThanOrEqual(8)
  })

  test('the join bar follows visitors and steps aside for the offer', async ({ page }) => {
    await openHome(page)
    const bar = page.getByTestId('join-bar')
    await expect(bar).toBeHidden()
    await scrollToElement(page, '[data-testid="built"]')
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('12 months')
    await expect(bar.getByRole('link', { name: 'Become a Citizen' })).toHaveAttribute(
      'href',
      '/citizen'
    )
    await scrollToElement(page, '[data-testid="offer-cta"]')
    await expect(bar).toBeHidden()
    await scrollToElement(page, '[data-testid="built"]')
    await bar.getByRole('button', { name: 'Close' }).click()
    await expect(bar).toHaveCount(0)
  })

  test('the Town Hall offers a free first step', async ({ page }) => {
    await openHome(page)
    const step = page.getByTestId('town-hall-step')
    await expect(step.getByRole('link', { name: 'How to watch' })).toHaveAttribute(
      'href',
      '/townhall'
    )
    await expect(step.getByRole('textbox', { name: 'Email address' })).toBeVisible()
  })

  test('the DAO is explained, with the treasury to check', async ({ page }) => {
    await openHome(page)
    const why = page.getByTestId('why-dao')
    await expect(why.getByRole('heading', { name: 'Why a DAO?' })).toBeVisible()
    await expect(why.getByRole('link', { name: 'See our spending' })).toHaveAttribute(
      'href',
      '/treasury'
    )
  })

  test('mission control powers on when it scrolls into view', async ({ page }) => {
    await openHome(page)
    const picture = page.getByTestId('dao-control').getByRole('img', { name: /Flight controllers/ })
    await picture.scrollIntoViewIfNeeded()
    await expect(picture).toBeVisible()
    await expect(picture).toHaveCSS('filter', 'brightness(1) saturate(1)', { timeout: 10000 })
  })

  test('the offer shows what to do after joining', async ({ page }) => {
    await openHome(page)
    const steps = page.getByTestId('after-you-join').getByRole('listitem')
    await expect(steps).toHaveCount(3)
    await expect(steps.first()).toContainText('live every Thursday')
  })

  test('the Citizen pass tilts toward the mouse and settles back', async ({ page }) => {
    await openHome(page)
    const pass = page.getByTestId('citizen-pass')
    await pass.scrollIntoViewIfNeeded()
    await expect(pass).toContainText('MOONEY to vote on community decisions')
    await pass.hover({ position: { x: 40, y: 60 } })
    await expect(pass).toHaveAttribute('data-held', 'true')
    await page.mouse.move(5, 5)
    await expect(pass).not.toHaveAttribute('data-held', 'true')
  })

  test('people who are not ready to join can take the newsletter', async ({ page }) => {
    await openHome(page)
    const newsletter = page.getByTestId('town-hall-step')
    await expect(newsletter.getByRole('textbox', { name: 'Email address' })).toBeVisible()
    await newsletter.getByRole('button', { name: 'Subscribe' }).click()
    await expect(newsletter.getByRole('alert')).toContainText('valid email')
  })

  test('no free month is offered', async ({ page }) => {
    await openHome(page)
    await expect(page.locator('main, body').first()).not.toContainText(/month free|free month/i)
  })

  test('the funding cycle and the average reward show real figures', async ({ page }) => {
    await openHome(page)
    await expect(page.getByTestId('funding-cycle')).toContainText(/\$[\d,]+/)
    await expect(page.getByTestId('funding-cycle')).toContainText('Members vote')
    await expect(page.getByTestId('average-reward')).toContainText('$117')
  })

  test('each race on the way to the base names real contenders and takes a prediction', async ({
    page,
  }) => {
    await openHome(page)
    const section = page.locator('section[data-cta-location="moon-base"]')
    for (const [step, contender, href] of [
      ['Land', /Griffin|Nova-C|Blue Ghost|Blue Moon|Chang|ispace|Starship/, '/deprize/arb/1'],
      ['Drive', /FLIP|CubeRover|MAPP|Tenacious|Iris/, '/deprize/arb/2'],
      ['Water', /Chang|VIPER|IM-4|LUPEX|PROMISE/, '/deprize/arb/3'],
      ['Night', /Harmonia|NITE|battery/, '/deprize/shared-night-shift'],
    ] as const) {
      await section.getByRole('button', { name: new RegExp(`^${step}`) }).click()
      const link = section.getByRole('link', { name: 'Predict for free' })
      await expect(link).toHaveCount(1)
      await expect(link).toHaveAttribute('href', new RegExp(`^${href}(#|$)`))
      await expect(
        section.locator('p', { hasText: contender }).filter({ visible: true })
      ).toHaveCount(1)
    }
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

  test('holds the Moon base still and shows the whole track record', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)
    await expect(page.locator('html')).not.toHaveClass(/ch-motion/)
    const base = page.getByTestId('moon-base')
    await base.scrollIntoViewIfNeeded()
    await expect(base).toHaveAttribute('data-step', '5')
    for (const stop of await page.getByTestId('record-stop').all()) {
      await stop.scrollIntoViewIfNeeded()
      await expect(stop.getByRole('link').first()).toBeVisible()
    }
    await expect(page.getByTestId('ground-record')).toBeVisible()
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

for (const width of [320, 390]) {
  test(`every Moon base label is whole and clear of the others at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)
    await scrollToElement(page, '[data-testid="moon-base"]')
    for (const [step, labels] of [
      ['Land', 3],
      ['Drive', 3],
      ['Water', 2],
      ['Night', 2],
    ] as const) {
      await page.getByRole('button', { name: new RegExp(`^${step}`) }).click()
      await expect(
        page.locator('[data-testid="moon-base"] span[aria-hidden][data-on="true"]')
      ).toHaveCount(labels)
      const boxes = await page
        .locator('[data-testid="moon-base"] span[aria-hidden][data-on="true"]')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
      const whole = boxes.filter((box) => box.left >= 0 && box.right <= width)
      expect(whole.length).toBe(labels)
      for (const [i, a] of whole.entries()) {
        for (const b of whole.slice(i + 1)) {
          const apart =
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
          expect(apart).toBe(true)
        }
      }
    }
  })
}

test('phone header and hero buttons line up, clear of the project banner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)
  const signIn = await page.locator('#sign-in-button-mobile').boundingBox()
  const join = await page.getByRole('link', { name: 'Join', exact: true }).boundingBox()
  expect(signIn!.height).toBe(join!.height)
  expect(signIn!.y).toBe(join!.y)

  const cta = await page.getByTestId('hero-cta').boundingBox()
  const film = await page.getByTestId('hero-film').boundingBox()
  expect(film!.width).toBe(cta!.width)
  expect(film!.height).toBeCloseTo(cta!.height, 0)
  await expect(page.getByRole('button', { name: 'Close banner' })).toHaveCount(0)
})

test('visitors get the join bar, and it stays off the footer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)
  await scrollToElement(page, '[data-testid="built"]')
  await expect(page.getByTestId('join-bar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close banner' })).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.getByTestId('join-bar')).toBeHidden()
})
