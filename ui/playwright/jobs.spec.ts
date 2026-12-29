import { expect, Page, test } from '@playwright/test'

// The jobs board. Needs a reachable Tableland gateway with an open role. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/jobs.spec.ts

const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
}

const roles = (page: Page) => page.locator('#jobs-content li')

async function openJobs(page: Page) {
  await page.goto('/jobs', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: 'Jobs' })).toBeVisible()
  await expect(roles(page).first()).toBeVisible()
}

function shared() {
  test('recovers from an empty search', async ({ page }) => {
    await openJobs(page)
    const count = await roles(page).count()
    await page.getByRole('textbox', { name: 'Search roles, skills, teams' }).fill('zzqxnothing')
    await expect(page.getByText('No open roles match.')).toBeVisible()
    await page.getByRole('button', { name: 'Show all roles' }).click()
    await expect(roles(page)).toHaveCount(count)
  })

  test('a role opens its own page', async ({ page }) => {
    await openJobs(page)
    await expect(roles(page).first().getByRole('link')).toHaveAttribute('href', /^\/jobs\/\d+/)
  })

  test('the page does not carry how to apply', async ({ page }) => {
    await openJobs(page)
    expect(await page.locator('#__NEXT_DATA__').textContent()).not.toContain('contactInfo')
  })

  test('nothing overflows sideways', async ({ page }) => {
    await openJobs(page)
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
  })
}

test.describe('jobs on a phone', shared)

test.describe('jobs on a desktop', () => {
  test.use(DESKTOP)
  shared()
})

test.describe("a role's page", () => {
  test('shows the way to apply on the first screen, not the details', async ({ page }) => {
    await openJobs(page)
    await page.goto((await roles(page).first().getByRole('link').getAttribute('href'))!, {
      waitUntil: 'domcontentloaded',
    })
    const join = page.getByRole('link', { name: 'Become a Citizen to apply' })
    await expect(join).toBeInViewport()
    await expect(join).toHaveAttribute('href', '/join')
    const data = JSON.parse((await page.locator('#__NEXT_DATA__').textContent())!)
    expect(data.props.pageProps.job.contactInfo).toBe('')
    expect(data.props.pageProps.doc?.applyUrl).toBeUndefined()
  })

  test('a closed role says so', async ({ page }) => {
    // Posted in 2024.
    await page.goto('/jobs/12', { waitUntil: 'domcontentloaded' })
    await expect(page.getByText('Applications have closed.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Become a Citizen to apply' })).toHaveCount(0)
  })

  test("an address that isn't a role is not found", async ({ page }) => {
    for (const path of ['/jobs/28abc', '/jobs/99999999']) {
      expect((await page.goto(path, { waitUntil: 'domcontentloaded' }))!.status(), path).toBe(404)
    }
  })
})
