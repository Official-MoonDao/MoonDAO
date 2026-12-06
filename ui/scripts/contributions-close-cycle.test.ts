const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { test } = require('node:test')
const cycle = require('./contributions-close-cycle.cjs')

const root = path.resolve(__dirname, '../..')
const scriptPath = path.join(__dirname, 'propose-contributions-close-cycle.ts')
const workflowPath = path.join(root, '.github/workflows/contributions-quarter-close.yml')
const docPath = path.join(root, 'docs/CONTRIBUTIONS_TABLE_PLAN.md')

test('next quarter rolls Q4 into Q1 and steps the other quarters', () => {
  assert.equal(cycle.nextQuarterId(20264), 20271)
  assert.equal(cycle.nextQuarterId(20271), 20272)
  assert.equal(cycle.nextQuarterId(20272), 20273)
  assert.equal(cycle.nextQuarterId(20273), 20274)
  assert.equal(cycle.nextQuarterId(20274), 20281)
  assert.throws(() => cycle.nextQuarterId(20265))
  assert.throws(() => cycle.nextQuarterId(20260))
  assert.throws(() => cycle.nextQuarterId(20264.5))
})

test('resolveNext uses the quarter roll or an integer override above current', () => {
  assert.equal(cycle.resolveNext(20264), 20271)
  assert.equal(cycle.resolveNext(20264, undefined), 20271)
  assert.equal(cycle.resolveNext(20264, 202701), 202701)
  assert.throws(() => cycle.resolveNext(20264, 20264))
  assert.throws(() => cycle.resolveNext(20264, 20263))
  assert.throws(() => cycle.resolveNext(20264, 20271.5))
})

test('quarterEnd is the last day of the cycle being closed', () => {
  assert.equal(cycle.quarterEnd(20264), '2026-12-31')
  assert.equal(cycle.quarterEnd(20271), '2027-03-31')
  assert.equal(cycle.quarterEnd(20272), '2027-06-30')
  assert.equal(cycle.quarterEnd(20273), '2027-09-30')
  assert.equal(cycle.quarterEnd(20274), '2027-12-31')
  assert.throws(() => cycle.quarterEnd(20265))
})

test('assertOwner matches addresses without case and rejects a different one', () => {
  cycle.assertOwner(cycle.ADMIN_SAFE, cycle.ADMIN_SAFE.toLowerCase())
  assert.throws(() => cycle.assertOwner(cycle.CONTRIBUTIONS, cycle.ADMIN_SAFE))
  assert.throws(() => cycle.assertNextGreater(20264, 20264))
  assert.throws(() => cycle.assertNextGreater(20264, 20263))
  cycle.assertNextGreater(20264, 20271)
})

test('identicalPending matches to and data together', () => {
  const data = cycle.CLOSE_CALLDATA_20271
  assert.equal(cycle.identicalPending([], cycle.CONTRIBUTIONS, data), false)
  assert.equal(
    cycle.identicalPending(
      [{ to: cycle.CONTRIBUTIONS.toLowerCase(), data: data.toUpperCase() }],
      cycle.CONTRIBUTIONS,
      data
    ),
    true
  )
  assert.equal(
    cycle.identicalPending([{ to: cycle.ADMIN_SAFE, data }], cycle.CONTRIBUTIONS, data),
    false
  )
  assert.equal(
    cycle.identicalPending(
      [{ to: cycle.CONTRIBUTIONS, data: '0x1234' }],
      cycle.CONTRIBUTIONS,
      data
    ),
    false
  )
  assert.equal(
    cycle.identicalPending([{ to: cycle.CONTRIBUTIONS, data: '' }], cycle.CONTRIBUTIONS, data),
    false
  )
})

test('assertProposer accepts only a delegate who is not an owner', () => {
  const delegate = '0x00000000000000000000000000000000000000aa'
  const owner = '0x00000000000000000000000000000000000000bb'
  const stranger = '0x00000000000000000000000000000000000000cc'
  cycle.assertProposer(delegate, [owner], [delegate.toUpperCase()])
  assert.throws(() => cycle.assertProposer(owner, [owner], [owner, delegate]))
  assert.throws(() => cycle.assertProposer(stranger, [owner], [delegate]))
})

test('encodeCloseCycle and the transaction builder match the Admin Safe call', () => {
  const data = cycle.encodeCloseCycle(20271)
  assert.equal(data, cycle.CLOSE_CALLDATA_20271)
  const built = cycle.transactionBuilder({
    safe: cycle.ADMIN_SAFE,
    to: cycle.CONTRIBUTIONS,
    next: 20271,
    data,
  })
  assert.equal(built.chainId, '42161')
  assert.equal(built.meta.createdFromSafeAddress, cycle.ADMIN_SAFE)
  assert.equal(built.transactions.length, 1)
  assert.equal(built.transactions[0].to, cycle.CONTRIBUTIONS)
  assert.equal(built.transactions[0].value, '0')
  assert.equal(built.transactions[0].data, data)
  assert.equal(built.transactions[0].contractInputsValues.nextCycleId, '20271')
  assert.equal(built.transactions[0].contractMethod.name, 'closeCycle')
})

test('the proposer script can propose and cannot send', () => {
  const source = fs.readFileSync(scriptPath, 'utf8')
  for (const needle of ['createRequire', 'contributions-close-cycle.cjs', 'proposeTransaction']) {
    assert.equal(source.includes(needle), true, needle)
  }
  for (const banned of [
    'executeTransaction',
    'confirmTransaction',
    'addSafeDelegate',
    'OPERATOR_PRIVATE_KEY',
    '--broadcast',
    'eth_sendTransaction',
  ]) {
    assert.equal(source.includes(banned), false, banned)
  }
})

test('the workflow schedules the 24th and stays a dry run by default', () => {
  const source = fs.readFileSync(workflowPath, 'utf8')
  for (const needle of [
    "cron: '0 16 24 3,6,9,12 *'",
    'workflow_dispatch',
    "default: '0'",
    'contents: read',
  ]) {
    assert.equal(source.includes(needle), true, needle)
  }
  assert.equal(
    source.includes('GITHUB_STEP_SUMMARY') || source.includes('$GITHUB_STEP_SUMMARY'),
    true
  )
  for (const banned of [
    'executeTransaction',
    'OPERATOR_PRIVATE_KEY',
    '--broadcast',
    'addSafeDelegate',
  ]) {
    assert.equal(source.includes(banned), false, banned)
  }
})

test('the contributions doc states the on-chain cap and the close job', () => {
  const doc = fs.readFileSync(docPath, 'utf8')
  assert.equal(doc.includes('up to 5 each'), false)
  assert.equal(doc.includes('Cap:** 5'), false)
  assert.equal(doc.includes('contributions-quarter-close.yml'), true)
  assert.equal(doc.includes('closeCycle'), true)
  assert.equal(/maxPerCycle[^\n]{0,80}13/.test(doc), true)
})
