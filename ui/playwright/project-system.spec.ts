import { expect, test } from '@playwright/test'

// Projects overview and Propose a project. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/project-system.spec.ts

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the overview shows its text and live projects', async ({ page }) => {
    await page.goto('/projects-overview', { waitUntil: 'domcontentloaded' })
    for (const name of [/Fund the work/, 'What we fund', 'How funding works', 'Active projects']) {
      const heading = page.getByRole('heading', { name })
      await expect(heading).toHaveCount(1)
      expect(
        await heading.evaluate((node) => {
          for (let el: Element | null = node; el; el = el.parentElement)
            if (getComputedStyle(el).opacity === '0') return 'hidden'
          return 'shown'
        })
      ).toBe('shown')
    }
    expect(
      await page.locator('main a[href^="/project/"], a[href^="/project/"]').count()
    ).toBeGreaterThan(0)
  })
})

test('page artwork starts a few pixels below the site header', async ({ page }) => {
  const gapBelowHeader = () =>
    page.evaluate(() => {
      const nav = [...document.querySelectorAll('nav')].find(
        (node) => node.getBoundingClientRect().height > 0
      )
      const artwork = document.querySelector('header')
      if (!nav || !artwork) return -1
      return artwork.getBoundingClientRect().top - nav.getBoundingClientRect().bottom
    })

  for (const size of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size)
    for (const path of ['/projects-overview', '/proposals', '/proposal-template', '/partnerships']) {
      await page.goto(path)
      await expect(page.locator('header').first()).toBeVisible()
      await expect
        .poll(async () => gapBelowHeader(), { message: `${path} at ${size.width}px` })
        .toBeGreaterThanOrEqual(6)
      expect(await gapBelowHeader(), `${path} at ${size.width}px`).toBeLessThanOrEqual(16)
    }
  }
})

test('a proposal says what is missing, and reads its budget back', async ({ page }) => {
  let table = '| Item | Cost |\n| --- | --- |\n| Parts | $400 |'
  await page.route('**/api/google/docs/fetch', (route) =>
    route.fulfill({
      json: { title: 'Seal test rig', content: `# Abstract\n\nA rig.\n\n# Budget\n\n${table}` },
    })
  )
  await page.goto('/proposals')
  const importDocument = async () => {
    await expect(async () => {
      await page
        .getByLabel('Import from Google Docs')
        .fill('https://docs.google.com/document/d/example/edit')
      await page.getByRole('button', { name: 'Import', exact: true }).click({ timeout: 1000 })
    }).toPass()
  }

  await expect(async () => {
    await page.getByRole('button', { name: 'Check my proposal' }).click()
    await expect(page.getByText('Import your document first.')).toBeVisible({ timeout: 1000 })
  }).toPass()

  await importDocument()
  await expect(page.getByLabel('Title')).toHaveValue('Seal test rig')
  await expect(page.getByRole('region', { name: 'How it will look' })).toContainText('A rig.')
  await expect(page.getByText('$400', { exact: true }).last()).toBeVisible()

  table = '| Item | Cost |\n| --- | --- |\n| Total | not sure yet |'
  await importDocument()
  await expect(page.getByText('voters would see $0')).toBeVisible()

  // It is still there after a reload.
  await page.reload()
  await page.getByRole('button', { name: 'Continue with it' }).click()
  await expect(page.getByLabel('Title')).toHaveValue('Seal test rig')
  await expect(page.getByRole('region', { name: 'How it will look' })).toContainText('A rig.')
})

test('a broken edit link is not a blank new proposal', async ({ page }) => {
  for (const id of ['abc', '1 OR 1=1', '99999999']) {
    const response = await page.goto(`/proposals?tokenId=${encodeURIComponent(id)}`, {
      waitUntil: 'domcontentloaded',
    })
    expect(response!.status()).toBe(404)
  }
})

test('the template copies with its headings and tables', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/proposal-template')

  const status = page.getByRole('status').filter({ hasText: 'Copied' })
  await expect(async () => {
    await page.getByRole('button', { name: 'Copy the template' }).click()
    await expect(status).toBeVisible({ timeout: 1000 })
  }).toPass()

  const html = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return (await item.getType('text/html')).text()
  })
  expect(html).toContain('<h1>Budget (Table C)</h1>')
  expect(html).toContain('<table>')
})
