import { expect, Page, test } from '@playwright/test'

const saved = (page: Page) =>
  page.evaluate(() => ({
    analytics: localStorage.getItem('cookie_consent'),
    adsOff: localStorage.getItem('md_ad_opt_out'),
  }))

async function open(page: Page, country: string | null) {
  await page.route('**/api/geo/country', (route) => route.fulfill({ json: { country } }))
  const looked = page.waitForResponse('**/api/geo/country')
  await page.goto('/privacy-choices', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your privacy choices')
  await looked
  const analytics = page.getByRole('group', { name: 'Analytics' })
  const ads = page.getByRole('group', { name: 'Sharing for advertising' })
  await expect(analytics).toBeVisible()
  return { analytics, ads }
}

const pressed = (group: ReturnType<Page['getByRole']>, name: string) =>
  expect(group.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')

for (const width of [390, 1440]) {
  test(`fits ${width}px and asks for nothing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page, 'GB')
    await expect(page.getByText('We use cookies')).toHaveCount(0)
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(extra).toBe(0)
  })
}

test('outside the US everything starts off, and analytics is not a yes to ads', async ({
  page,
}) => {
  const { analytics, ads } = await open(page, 'GB')
  await pressed(analytics, 'Off')
  await expect(page.getByText('Off, because analytics is off.')).toBeVisible()
  expect(await saved(page)).toEqual({ analytics: null, adsOff: null })

  await analytics.getByRole('button', { name: 'On' }).click()
  await expect(page.getByText('Saved in this browser.')).toBeVisible()
  await pressed(analytics, 'On')
  await pressed(ads, 'Off')
  expect(await saved(page)).toEqual({ analytics: 'true', adsOff: 'true' })
})

test('in the US both start on, and each can be turned off', async ({ page }) => {
  const { analytics, ads } = await open(page, 'US')
  await pressed(analytics, 'On')
  await pressed(ads, 'On')

  await ads.getByRole('button', { name: 'Off' }).click()
  await pressed(ads, 'Off')
  expect(await saved(page)).toEqual({ analytics: 'true', adsOff: 'true' })

  await analytics.getByRole('button', { name: 'Off' }).click()
  await pressed(analytics, 'Off')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await pressed(analytics, 'Off')
  expect((await saved(page)).analytics).toBe('false')
})

test('says so when the country is not known, instead of guessing', async ({ page }) => {
  const { analytics } = await open(page, null)
  await expect(page.getByText('We could not tell which country you are in')).toBeVisible()
  await expect(analytics.locator('[aria-pressed="true"]')).toHaveCount(0)
  expect(await saved(page)).toEqual({ analytics: null, adsOff: null })

  await analytics.getByRole('button', { name: 'Off' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Analytics is off.' })).toBeVisible()
  await pressed(analytics, 'Off')
})
