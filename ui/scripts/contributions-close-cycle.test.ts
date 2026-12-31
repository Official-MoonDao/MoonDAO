import fs from 'fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'path'
import { authorizeRenewalCron } from '../lib/citizen/renewalCronAuth'
import * as closeCycle from '../lib/contributions/closeCycle'
import {
  ADMIN_SAFE,
  EXPECTED_HSM,
  QUEUE_URL,
  assertLiveProposer,
  assertOwner,
  encodeCloseCycle,
  identicalPending,
  nextQuarterId,
  planClose,
  quarterEnd,
  resolveNext,
} from '../lib/contributions/closeCycle'
import handler from '../pages/api/cron/contributions-quarter-close'

const CALLDATA = '0x3f6fff4e0000000000000000000000000000000000000000000000000000000000004f2f'

const repo = path.resolve(__dirname, '../..')

function read(rel: string): string {
  return fs.readFileSync(path.join(repo, rel), 'utf8')
}

function assertAbsent(source: string, needles: string[]) {
  for (const needle of needles) {
    assert.equal(source.includes(needle), false, needle)
  }
}

test('next quarter id rolls Q4 into Q1 and rejects a bad quarter digit', () => {
  assert.equal(nextQuarterId(20264), 20271)
  assert.equal(nextQuarterId(20271), 20272)
  assert.equal(nextQuarterId(20272), 20273)
  assert.equal(nextQuarterId(20273), 20274)
  assert.equal(nextQuarterId(20274), 20281)
  assert.throws(() => nextQuarterId(20265))
  assert.throws(() => nextQuarterId(20260))
})

test('resolveNext uses the quarter roll or an integer override', () => {
  assert.equal(resolveNext(20264), 20271)
  assert.equal(resolveNext(20264, 202701), 202701)
  assert.throws(() => resolveNext(20264, 20264))
  assert.throws(() => resolveNext(20264, 20263))
})

test('quarterEnd is the last day of the cycle being closed', () => {
  assert.equal(quarterEnd(20264), '2026-12-31')
  assert.equal(quarterEnd(20271), '2027-03-31')
  assert.equal(quarterEnd(20272), '2027-06-30')
  assert.equal(quarterEnd(20273), '2027-09-30')
  assert.equal(quarterEnd(20274), '2027-12-31')
})

test('assertOwner matches checksum case and rejects a different address', () => {
  assertOwner(ADMIN_SAFE.toLowerCase(), ADMIN_SAFE)
  assert.throws(() => assertOwner('0x0000000000000000000000000000000000000001', ADMIN_SAFE))
})

test('identicalPending matches to and data together', () => {
  const to = '0xdf72dB1BB0a1aDdc6A97628513726090C6223669'
  assert.equal(identicalPending([], to, CALLDATA), false)
  assert.equal(
    identicalPending([{ to: to.toLowerCase(), data: CALLDATA.toUpperCase() }], to, CALLDATA),
    true
  )
  assert.equal(identicalPending([{ to, data: '0x1234' }], to, CALLDATA), false)
  assert.equal(identicalPending([{ to: ADMIN_SAFE, data: CALLDATA }], to, CALLDATA), false)
  assert.equal(identicalPending([{ to, data: null }], to, CALLDATA), false)
})

test('planClose builds one closeCycle transaction and refuses the bad cases', () => {
  const plan = planClose({
    owner: ADMIN_SAFE,
    currentCycleId: 20264,
    pending: [],
  })
  assert.equal(plan.next, 20271)
  assert.equal(plan.quarterEnd, '2026-12-31')
  assert.equal(plan.calldata, CALLDATA)
  assert.equal(plan.safeUrl, QUEUE_URL)
  assert.equal(plan.transactionBuilder.chainId, '42161')
  assert.equal(plan.transactionBuilder.transactions.length, 1)
  assert.equal(plan.transactionBuilder.transactions[0].value, '0')
  assert.equal(plan.transactionBuilder.transactions[0].data, CALLDATA)
  assert.equal(encodeCloseCycle(20271), CALLDATA)
  assert.throws(() =>
    planClose({
      owner: '0x0000000000000000000000000000000000000001',
      currentCycleId: 20264,
      pending: [],
    })
  )
  assert.throws(() =>
    planClose({
      owner: ADMIN_SAFE,
      currentCycleId: 20264,
      pending: [],
      override: 20263,
    })
  )
  assert.throws(() =>
    planClose({
      owner: ADMIN_SAFE,
      currentCycleId: 20264,
      pending: [{ to: plan.transactionBuilder.transactions[0].to, data: plan.calldata }],
    })
  )
})

test('assertLiveProposer accepts the expected HSM only when it is a delegate', () => {
  assertLiveProposer({
    available: true,
    address: EXPECTED_HSM,
    delegates: [EXPECTED_HSM.toLowerCase()],
  })
  assert.throws(() =>
    assertLiveProposer({ available: false, address: EXPECTED_HSM, delegates: [EXPECTED_HSM] })
  )
  assert.throws(() =>
    assertLiveProposer({
      available: true,
      address: '0x0000000000000000000000000000000000000001',
      delegates: [EXPECTED_HSM],
    })
  )
  assert.throws(() => assertLiveProposer({ available: true, address: EXPECTED_HSM, delegates: [] }))
})

test('a refused proposal returns the reason and a batch a signer can import', async () => {
  const mutable = closeCycle as any
  const { prepareClose, proposePrepared } = mutable
  const secret = process.env.CRON_SECRET
  const plan = planClose({ owner: ADMIN_SAFE, currentCycleId: 20264, pending: [] })
  let status = 0
  let body: any
  const res: any = {
    status: (code: number) => ((status = code), res),
    json: (value: unknown) => ((body = value), res),
  }
  try {
    process.env.CRON_SECRET = 'secret'
    mutable.prepareClose = async () => plan
    mutable.proposePrepared = async () => {
      throw new closeCycle.CloseCycleRefusal('HSM is not an Admin Safe delegate')
    }
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer secret' }, query: { live: '1' } } as any,
      res
    )
  } finally {
    Object.assign(mutable, { prepareClose, proposePrepared })
    if (secret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = secret
  }
  assert.equal(status, 409)
  assert.equal(body.error, 'HSM is not an Admin Safe delegate')
  assert.equal(body.safeUrl, QUEUE_URL)
  assert.equal(body.transactionBuilder.transactions[0].data, CALLDATA)
})

test('cron auth fails closed when the secret is missing or wrong', () => {
  for (const result of [
    authorizeRenewalCron(undefined, undefined),
    authorizeRenewalCron('', 'x'),
    authorizeRenewalCron('   ', undefined),
  ]) {
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.status, 503)
  }
  const wrong = authorizeRenewalCron('secret', 'other')
  assert.equal(wrong.ok, false)
  if (!wrong.ok) assert.equal(wrong.status, 401)
  assert.deepEqual(authorizeRenewalCron('secret', 'secret'), { ok: true })
})

test('route, planner, script, workflow, and doc stay propose-only', () => {
  const route = read('ui/pages/api/cron/contributions-quarter-close.ts')
  const planner = read('ui/lib/contributions/closeCycle.ts')
  const script = read('ui/scripts/propose-contributions-close-cycle.ts')
  const workflow = read('.github/workflows/contributions-quarter-close.yml')
  const doc = read('docs/CONTRIBUTIONS_TABLE_PLAN.md')
  const routeForbidden = [
    'executeTransaction',
    'sendTransaction',
    'sendTransactionBatch',
    'createHSMWallet',
    'addSafeDelegate',
    'OPERATOR_PRIVATE_KEY',
    'contribution-notifications',
  ]

  assert.ok(route.includes('authorizeRenewalCron(process.env.CRON_SECRET, providedSecret(req))'))
  assert.ok(route.includes('prepareClose'))
  assert.ok(route.includes('proposePrepared'))
  assertAbsent(route, routeForbidden)

  assert.ok(planner.includes('proposeTransaction'))
  assert.ok(planner.includes('signMessage'))
  assert.ok(planner.includes('CONTRIBUTIONS_ADDRESSES'))
  assert.equal(
    planner.split('\n').some((line) => /^import .*hsm-signer/.test(line)),
    false
  )
  assertAbsent(planner, [
    'executeTransaction',
    'sendTransaction',
    'sendTransactionBatch',
    'createHSMWallet',
    'confirmTransaction',
    'addSafeDelegate',
    'OPERATOR_PRIVATE_KEY',
    '--broadcast',
    'eth_sendTransaction',
  ])

  assert.ok(script.includes('prepareClose'))
  assert.ok(script.includes('proposePrepared'))
  assertAbsent(script, routeForbidden)

  assert.ok(workflow.includes("cron: '0 16 24 3,6,9,12 *'"))
  assert.ok(workflow.includes('workflow_dispatch'))
  assert.ok(workflow.includes("default: '0'"))
  assert.ok(workflow.includes('MOONDAO_SITE_URL'))
  assert.ok(workflow.includes('CRON_SECRET'))
  assert.ok(workflow.includes('GITHUB_STEP_SUMMARY'))
  assert.ok(workflow.includes('contents: read'))
  assertAbsent(workflow, [
    'executeTransaction',
    'sendTransaction',
    'addSafeDelegate',
    'OPERATOR_PRIVATE_KEY',
    'GCP_SIGNER_SERVICE_ACCOUNT',
    '--broadcast',
    'actions/checkout',
    'yarn',
  ])

  assert.equal(doc.includes('up to 5 each'), false)
  assert.equal(doc.includes('Cap:** 5'), false)
  assert.match(doc, /maxPerCycle[\s\S]{0,40}13/)
  assert.ok(doc.includes('contributions-quarter-close.yml'))
  assert.ok(doc.includes('closeCycle'))
})
