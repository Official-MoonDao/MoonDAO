import { CONTRIBUTIONS_ADDRESSES } from 'const/config'
import fs from 'fs'
import assert from 'node:assert/strict'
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
  isCloseDue,
  nextQuarterId,
  planClose,
  quarterEnd,
  resolveNext,
  type ClosePlan,
} from '../lib/contributions/closeCycle'
import handler from '../pages/api/cron/contributions-quarter-close'

const CALLDATA = '0x3f6fff4e0000000000000000000000000000000000000000000000000000000000004f2f'

const repo = path.resolve(__dirname, '../..')

function read(rel: string): string {
  return fs.readFileSync(path.join(repo, rel), 'utf8')
}

function pendingPlan(): ClosePlan {
  return planClose({
    owner: ADMIN_SAFE,
    currentCycleId: 20264,
    pending: [{ to: CONTRIBUTIONS_ADDRESSES.arbitrum, data: CALLDATA }],
  })
}

/** Calls the route at a fixed time, with the chain and the Safe replaced. */
async function callRoute(input: { now: string; plan: ClosePlan; live?: string; fail?: Error }) {
  const mutable = closeCycle as any
  const { prepareClose, proposePrepared } = mutable
  const secret = process.env.CRON_SECRET
  const result = { status: 0, body: undefined as any, proposals: 0 }
  const res: any = {
    status: (code: number) => ((result.status = code), res),
    json: (value: unknown) => ((result.body = value), res),
  }
  const realNow = Date.now
  Date.now = () => Date.parse(input.now)
  try {
    process.env.CRON_SECRET = 'secret'
    mutable.prepareClose = async () => input.plan
    mutable.proposePrepared = async () => {
      result.proposals++
      if (input.fail) throw input.fail
      return { safeTxHash: '0x1', safeUrl: QUEUE_URL }
    }
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer secret' },
        query: input.live ? { live: input.live } : {},
      } as any,
      res
    )
  } finally {
    Date.now = realNow
    Object.assign(mutable, { prepareClose, proposePrepared })
    if (secret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = secret
  }
  return result
}

function assertAbsent(source: string, needles: string[]) {
  for (const needle of needles) {
    assert.equal(source.includes(needle), false, needle)
  }
}

it('next quarter id rolls Q4 into Q1 and rejects a bad quarter digit', () => {
  assert.equal(nextQuarterId(20264), 20271)
  assert.equal(nextQuarterId(20271), 20272)
  assert.equal(nextQuarterId(20272), 20273)
  assert.equal(nextQuarterId(20273), 20274)
  assert.equal(nextQuarterId(20274), 20281)
  assert.throws(() => nextQuarterId(20265))
  assert.throws(() => nextQuarterId(20260))
})

it('resolveNext uses the quarter roll or an integer override', () => {
  assert.equal(resolveNext(20264), 20271)
  assert.equal(resolveNext(20264, 202701), 202701)
  assert.throws(() => resolveNext(20264, 20264))
  assert.throws(() => resolveNext(20264, 20263))
})

it('quarterEnd is the last day of the cycle being closed', () => {
  assert.equal(quarterEnd(20264), '2026-12-31')
  assert.equal(quarterEnd(20271), '2027-03-31')
  assert.equal(quarterEnd(20272), '2027-06-30')
  assert.equal(quarterEnd(20273), '2027-09-30')
  assert.equal(quarterEnd(20274), '2027-12-31')
})

it('assertOwner matches checksum case and rejects a different address', () => {
  assertOwner(ADMIN_SAFE.toLowerCase(), ADMIN_SAFE)
  assert.throws(() => assertOwner('0x0000000000000000000000000000000000000001', ADMIN_SAFE))
})

it('identicalPending matches to and data together', () => {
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

it('any queued close counts as pending, unless a person asked for a specific code', () => {
  const other = { to: CONTRIBUTIONS_ADDRESSES.arbitrum, data: encodeCloseCycle(20272) }
  const base = { owner: ADMIN_SAFE, currentCycleId: 20264, pending: [other] }
  assert.equal(planClose(base).pending, true)
  assert.equal(planClose({ ...base, override: 20271 }).pending, false)
  assert.equal(
    planClose({
      ...base,
      pending: [
        { ...other, data: '0x12345678' },
        { ...other, to: ADMIN_SAFE },
      ],
    }).pending,
    false
  )
})

it('planClose refuses a cycle whose close date cannot be read', () => {
  assert.throws(
    () => planClose({ owner: ADMIN_SAFE, currentCycleId: 202701, pending: [] }),
    /close date/
  )
})

it('planClose builds one closeCycle transaction and refuses the bad cases', () => {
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
  assert.equal(plan.pending, false)
  assert.equal(pendingPlan().pending, true)
})

it('a plan that is already pending can never be proposed', async () => {
  await assert.rejects(closeCycle.proposePrepared(pendingPlan()), /already pending/)
})

// Each run is checked up to 7 hours late, because GitHub often starts schedules late.
const LATE_HOURS = [0, 5, 7]

function runsFor(year: number, quarter: number): Date[] {
  const runs: Date[] = []
  const firstRun = Date.UTC(year, quarter * 3 - 1, 24, 16)
  const lastRun = Date.UTC(year, quarter * 3, 10, 16)
  for (let at = firstRun; at <= lastRun; at += 24 * 60 * 60 * 1000) runs.push(new Date(at))
  return runs
}

function localDay(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)
}

it('every scheduled run is due for the old quarter and not for the new one', () => {
  for (const current of [20264, 20271, 20272, 20273, 20274]) {
    const runs = runsFor(Math.floor(current / 10), current % 10)
    for (const run of runs) {
      for (const late of LATE_HOURS) {
        const at = new Date(run.getTime() + late * 60 * 60 * 1000)
        assert.equal(localDay(at, 'America/Los_Angeles'), localDay(at, 'UTC'), at.toISOString())
        assert.equal(
          isCloseDue(quarterEnd(current), at.getTime()),
          true,
          `${current} ${at.toISOString()}`
        )
        const opened = nextQuarterId(current)
        assert.equal(
          isCloseDue(quarterEnd(opened), at.getTime()),
          false,
          `${opened} ${at.toISOString()}`
        )
      }
    }
  }
})

it('a close is due from 8 days before the quarter ends, at midnight UTC', () => {
  assert.equal(isCloseDue('2026-12-31', Date.parse('2026-12-22T23:59:59Z')), false)
  assert.equal(isCloseDue('2026-12-31', Date.parse('2026-12-23T00:00:00Z')), true)
  assert.equal(isCloseDue('2026-12-31', Date.parse('2027-06-01T00:00:00Z')), true)
})

it('live runs propose once, then wait, and never close the new quarter', async () => {
  const open = (currentCycleId: number) =>
    planClose({ owner: ADMIN_SAFE, currentCycleId, pending: [] })
  const cases: [string, ClosePlan, string, number][] = [
    ['2026-12-24T16:00:00Z', open(20264), 'proposed', 1],
    ['2026-12-25T16:00:00Z', pendingPlan(), 'already-pending', 0],
    // Executed early, on the 26th.
    ['2026-12-27T16:00:00Z', open(20271), 'not-due', 0],
    // Still open after the year rolls over, then closed on January 5.
    ['2027-01-05T16:00:00Z', open(20264), 'proposed', 1],
    ['2027-01-06T16:00:00Z', open(20271), 'not-due', 0],
  ]
  for (const [now, plan, mode, proposals] of cases) {
    const result = await callRoute({ now, plan, live: '1' })
    assert.equal(result.status, 200, now)
    assert.equal(result.body.mode, mode, now)
    assert.equal(result.proposals, proposals, now)
  }
})

it('a dry run proposes nothing and says whether a close is due or pending', async () => {
  const result = await callRoute({ now: '2026-12-25T16:00:00Z', plan: pendingPlan() })
  assert.equal(result.status, 200)
  assert.equal(result.body.mode, 'dry-run')
  assert.equal(result.body.due, true)
  assert.equal(result.body.pending, true)
  assert.equal(result.proposals, 0)
})

it('assertLiveProposer accepts the expected HSM only when it is a delegate', () => {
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

it('a refused proposal returns the reason and a batch a signer can import', async () => {
  const { status, body } = await callRoute({
    now: '2026-12-24T16:00:00Z',
    plan: planClose({ owner: ADMIN_SAFE, currentCycleId: 20264, pending: [] }),
    live: '1',
    fail: new closeCycle.CloseCycleRefusal('HSM is not an Admin Safe delegate'),
  })
  assert.equal(status, 409)
  assert.equal(body.error, 'HSM is not an Admin Safe delegate')
  assert.equal(body.safeUrl, QUEUE_URL)
  assert.equal(body.transactionBuilder.transactions[0].data, CALLDATA)
})

it('cron auth fails closed when the secret is missing or wrong', () => {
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

it('route, planner, script, workflow, and doc stay propose-only', () => {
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

  assert.deepEqual(workflow.match(/cron: '.*'/g), [
    "cron: '0 16 24-31 3,6,9,12 *'",
    "cron: '0 16 1-10 1,4,7,10 *'",
  ])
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
