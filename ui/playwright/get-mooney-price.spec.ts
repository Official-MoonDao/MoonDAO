import { expect, Page, test } from '@playwright/test'
import { ethers } from 'ethers'

// The swap quote on Get MOONEY, signed out, with the pools answered by a stub. Run with:
// PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 yarn playwright test playwright/get-mooney-price.spec.ts

const V3_QUOTE = '0xc6a5026a'
const ONE = ethers.utils.parseEther('1')
const encode = (types: string[], values: any[]) =>
  ethers.utils.defaultAbiCoder.encode(types, values)

/** 20 ETH in the v3 pool, 5 ETH in the v4 ones, 1,000 MOONEY per ETH. */
function answer(data: string) {
  const body = '0x' + data.slice(10)
  const v3 = data.startsWith(V3_QUOTE)
  const amountIn = v3
    ? ethers.utils.defaultAbiCoder.decode(
        ['tuple(address,address,uint256,uint24,uint160)'],
        body
      )[0][2]
    : ethers.utils.defaultAbiCoder.decode(
        ['tuple(tuple(address,address,uint24,int24,address),bool,uint128,bytes)'],
        body
      )[0][2]
  const reserve = ONE.mul(v3 ? 20 : 5)
  const out = amountIn.mul(1000).mul(reserve).div(reserve.add(amountIn))
  return v3
    ? encode(['uint256', 'uint160', 'uint32', 'uint256'], [out, 1, 0, 0])
    : encode(['uint256', 'uint256'], [out, 0])
}

async function openWithPools(page: Page) {
  await page.route(/rpc/, async (route) => {
    const body = route.request().postDataJSON()
    const calls = Array.isArray(body) ? body : [body]
    if (!calls.every((c) => c?.method === 'eth_call')) return route.fallback()
    const results = calls.map((c) => {
      try {
        return { jsonrpc: '2.0', id: c.id, result: answer(c.params[0].data) }
      } catch {
        return { jsonrpc: '2.0', id: c.id, error: { code: 3, message: 'execution reverted' } }
      }
    })
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: Array.isArray(body) ? results : results[0],
    })
  })
  await page.goto('/get-mooney', { waitUntil: 'domcontentloaded' })
}

async function pay(page: Page, amount: string) {
  const input = page.getByPlaceholder('0.0')
  await expect(async () => {
    await input.fill(amount)
    await expect(page.getByText('Details', { exact: true })).toBeVisible({ timeout: 1000 })
  }).toPass()
}

test('quotes the deepest pool and stays quiet about a small swap', async ({ page }) => {
  await openWithPools(page)
  await pay(page, '0.2')
  // 0.2 × 1000 × 20 / 20.2 from the v3 pool. The v4 pools would give 192.31.
  await expect(page.getByText('198.02')).toBeVisible()
  await expect(page.getByText('This swap moves the price')).toHaveCount(0)
})

test('warns about a large swap, and asks before a very large one', async ({ page }) => {
  await openWithPools(page)
  await pay(page, '2')
  await expect(page.getByText('You would get 9% less MOONEY')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(0)

  await pay(page, '10')
  await expect(page.getByText('You would get 33% less MOONEY')).toBeVisible()
  const accept = page.getByRole('checkbox', { name: 'Swap at this price anyway' })
  await accept.check()

  // Accepting one price does not accept the next.
  await pay(page, '20')
  await expect(page.getByText('You would get 50% less MOONEY')).toBeVisible()
  await expect(accept).not.toBeChecked()
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(over).toBeLessThanOrEqual(0)
})
