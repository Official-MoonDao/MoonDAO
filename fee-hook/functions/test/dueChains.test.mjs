// node --test fee-hook/functions/test/dueChains.test.mjs
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { WEEK, nobodyHoldsVMooney, readHook, skipReason } from '../dueChains.mjs'

const ready = { weekStart: 1000, checkedIn: 2, balance: 5n, now: 1000 + WEEK }

test('pays once the week is over, with check-ins and a balance', () => {
  assert.equal(skipReason(ready), null)
})

test('waits for the full week the contract requires', () => {
  assert.equal(skipReason({ ...ready, now: ready.now - 1 }), 'week not finished')
})

test('skips a week nobody checked in for', () => {
  assert.equal(skipReason({ ...ready, checkedIn: 0 }), 'no check-ins')
})

test('keeps check-ins when there is nothing to pay', () => {
  assert.equal(skipReason({ ...ready, balance: 0n }), 'nothing to pay')
})

test('reads a hook, and rejects an address with no contract', async () => {
  let noContract = false
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { method, params } = JSON.parse(body)
    const result = {
      eth_getBalance: '0x5',
      eth_getBlockByNumber: { timestamp: '0x64' },
      eth_call: noContract ? '0x' : params[0].data === '0x3b698348' ? '0x0a' : '0x03',
    }[method]
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result }))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  try {
    assert.deepEqual(await readHook(url, '0x0'), {
      weekStart: 10,
      checkedIn: 3,
      balance: 5n,
      now: 100,
    })
    noContract = true
    await assert.rejects(readHook(url, '0x0', 1), /empty result/)
  } finally {
    server.close()
  }
})

test('skips expired locks, and leaves every other refusal to the payout', async () => {
  let message = 'execution reverted: No balance'
  const server = createServer((req, res) => {
    req.resume()
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: 3, message } }))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  try {
    assert.equal(await nobodyHoldsVMooney(url, '0x0'), true)
    message = 'execution reverted: Transfer failed'
    assert.equal(await nobodyHoldsVMooney(url, '0x0'), false)
  } finally {
    server.close()
  }
})
