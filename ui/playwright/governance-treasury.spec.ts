import { expect, Page, test } from '@playwright/test'

// Governance and Treasury, signed out, with stand-in wallet data. Needs NEXT_PUBLIC_ASSETS_URL
// to be a Safe `/balances/usd` address. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/governance-treasury.spec.ts

const token = (symbol: string, balance: string, fiatBalance: string) => ({
  balance,
  fiatBalance,
  tokenInfo: { name: symbol, symbol, decimals: 18, address: '0x1' },
})
const transfer = (i: number, page: number) => ({
  hash: `0x${page}${i}`,
  from: '0x2',
  value: '500000000000000000',
  tokenDecimal: '18',
  tokenSymbol: i === 1 ? 'claim at scam.example' : 'DAI',
  timeStamp: '1700000000',
})

async function mockWallet(page: Page, fails = false) {
  await page.route(/balances\/usd/, (route) =>
    fails
      ? route.fulfill({ status: 500, body: 'down' })
      : route.fulfill({
          json: {
            fiatTotal: '20500.75',
            items: [
              token('DAI', '500000000000000000000', '500.75'),
              token('ETH', '5000000000000000000', '20000'),
              token('SCAM', '5000000000000000000', '1'),
            ],
          },
        })
  )
  await page.route(/api\.etherscan\.io/, (route) => {
    const at = Number(new URL(route.request().url()).searchParams.get('page'))
    return route.fulfill({
      json: fails
        ? { status: '0', message: 'NOTOK', result: 'rate limit' }
        : {
            status: '1',
            result: Array.from({ length: at === 1 ? 10 : 3 }, (_, i) => transfer(i, at)),
          },
    })
  })
}

test('treasury shows holdings and pages through transfers', async ({ page }) => {
  await mockWallet(page)
  await page.goto('/treasury', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('$20,500', { exact: true })).toBeVisible()
  await expect(page.getByText('SCAM', { exact: true })).toHaveCount(0)
  await expect(page.getByText('scam.example')).toHaveCount(0)
  await expect(page.getByText('Likely spam', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Show 1 likely spam transfer' })).toBeVisible()
  await expect(page.getByText('Received 0.5 DAI')).toHaveCount(9)
  await page.getByRole('button', { name: 'Show 1 likely spam transfer' }).click()
  await expect(page.getByText('Likely spam', { exact: true })).toHaveCount(1)
  await page.getByRole('button', { name: 'Older' }).click()
  await expect(page.getByText('Received 0.5 DAI')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Older' })).toBeDisabled()
  await page.getByRole('button', { name: 'Newer' }).click()
  await expect(page.getByText('Received 0.5 DAI')).toHaveCount(9)
})

test('a page of transfers that fails can be tried again', async ({ page }) => {
  await mockWallet(page)
  await page.goto('/treasury', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Received 0.5 DAI')).toHaveCount(9)
  await page.route(/api\.etherscan\.io/, (route) => route.abort(), { times: 1 })
  await page.getByRole('button', { name: 'Older' }).click()
  await expect(page.getByText("The transfers didn't load.")).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Received 0.5 DAI')).toHaveCount(2)
})

test('treasury says so when the wallet data fails', async ({ page }) => {
  await mockWallet(page, true)
  await page.goto('/treasury', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText("The balance didn't load.")).toBeVisible()
  await expect(page.getByText("The transfers didn't load.")).toBeVisible()
})

test('treasury holdings and transfers start on the same line on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await mockWallet(page)
  await page.goto('/treasury', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('$20,500', { exact: true })).toBeVisible()
  await expect(page.locator('ul').nth(1)).toBeVisible()
  const tops = await page.evaluate(() => {
    const lists = [...document.querySelectorAll('ul')]
    if (lists.length < 2) return null
    return {
      holdings: lists[0].getBoundingClientRect().top,
      transfers: lists[1].getBoundingClientRect().top,
    }
  })
  expect(tops).not.toBeNull()
  expect(Math.abs((tops?.holdings ?? 0) - (tops?.transfers ?? 0))).toBeLessThanOrEqual(4)
})

for (const path of ['/governance', '/treasury']) {
  test(`${path} leaves a gap between the header and the first heading`, async ({ page }) => {
    await mockWallet(page)
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
    const gap = await page.evaluate(() => {
      const header = document.querySelector('header')
      const heading = document.querySelector('h2')
      if (!header || !heading) return -1
      return heading.getBoundingClientRect().top - header.getBoundingClientRect().bottom
    })
    expect(gap).toBeGreaterThanOrEqual(8)
  })

  test(`${path} fits a phone and keeps its links real`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await mockWallet(page)
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(over).toBeLessThanOrEqual(0)
    if (path === '/governance') {
      await expect(page.getByRole('link', { name: /^Get MOONEY Swap/ })).toHaveAttribute(
        'href',
        '/get-mooney'
      )
      await expect(page.getByRole('button', { name: /Export your wallet/ })).toHaveCount(0)
    }
  })
}
