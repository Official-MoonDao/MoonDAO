/// <reference types="node" />
import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluateMdp271 } from '../lib/treasury/mdp271'

// Synthetic closes only. Offset 0 is the first day of the term.
function close(offset: number, aumUsd = 299_999.99) {
  return {
    date: new Date(Date.UTC(2026, 9, 1 + offset)).toISOString().slice(0, 10),
    source: 'official-daily-close',
    operatorVerified: true,
    safesComplete: true,
    pricesComplete: true,
    aumUsd,
  }
}

function run(days: number) {
  return Array.from({ length: days }, (_, i) => close(i))
}

test('only in-term days count; equality breaks a six-day run', () => {
  const closes = [close(-1), ...run(6), close(6, 300_000), ...run(13).slice(7)]
  const report = evaluateMdp271({ asOf: '2026-10-13', closes })
  assert.equal(report.status, 'not_triggered_as_of')
  assert.equal(report.firstVerifiedStreak, null)
  assert.equal(report.reviewRequired, false)
})

test('keeps the first trigger and Senate deadline across rebounds and later runs', () => {
  const closes = run(18)
  closes[8] = close(8, 400_000)
  const report = evaluateMdp271({ asOf: '2026-10-18', closes: closes.reverse() })
  assert.equal(report.status, 'triggered')
  assert.equal(report.reviewRequired, true)
  assert.deepEqual(report.firstVerifiedStreak, {
    startDate: '2026-10-01',
    triggerDate: '2026-10-07',
    senateDueBy: '2026-11-06',
    earlierTriggerPossible: false,
  })
})

test('March 31 counts; the Senate date can fall after the term', () => {
  const closes = run(183).map((row, i) => (i < 175 ? close(i, 300_000) : row))
  const asOf = '2027-03-31'
  assert.deepEqual(evaluateMdp271({ asOf, closes }).firstVerifiedStreak, {
    startDate: '2027-03-25',
    triggerDate: asOf,
    senateDueBy: '2027-04-30',
    earlierTriggerPossible: false,
  })
  closes[175] = close(175, 300_000)
  assert.equal(evaluateMdp271({ asOf, closes }).status, 'not_triggered_as_of')
})

test('missing first, middle and last dates or duplicates cannot count as closes', () => {
  for (const offset of [0, 3, 7]) {
    const closes = run(8).filter((_, i) => i !== offset)
    const report = evaluateMdp271({ asOf: '2026-10-08', closes })
    assert.equal(report.reviewRequired, true)
    assert.deepEqual(report.issues, [{ date: close(offset).date, reason: 'missing close' }])
    assert.equal(report.status, offset === 3 ? 'unknown' : 'triggered')
    if (offset !== 3) assert.equal(report.firstVerifiedStreak?.earlierTriggerPossible, offset === 0)
  }
  const duplicate = evaluateMdp271({
    asOf: '2026-10-07',
    closes: [...run(7), close(2)],
  })
  assert.equal(duplicate.status, 'unknown')
  assert.equal(duplicate.issues[0].reason, 'duplicate date')
})

test('unverified, incomplete, reconstructed and invalid closes require review', () => {
  for (const patch of [
    { operatorVerified: 'true' },
    { source: 'reconstructed' },
    { safesComplete: false },
    { pricesComplete: undefined },
    { aumUsd: null },
    { aumUsd: -1 },
    { aumUsd: Infinity },
    { aumUsd: '100' },
  ]) {
    const closes = run(8).map((row, i) => (i === 4 ? { ...row, ...patch } : row))
    const report = evaluateMdp271({ asOf: '2026-10-08', closes })
    assert.equal(report.status, 'unknown')
    assert.equal(report.firstVerifiedStreak, null)
    assert.equal(report.reviewRequired, true)
    assert.equal(report.issues[0].date, '2026-10-05')
  }
})

test('rejects unusable envelopes, out-of-term cutoffs and invalid dates', () => {
  for (const input of [
    run(7),
    { closes: run(7) },
    { asOf: '2026-09-30', closes: [] },
    { asOf: '2027-04-01', closes: [] },
    { asOf: '2027-03-01', closes: [{ date: '2027-02-29' }] },
  ])
    assert.throws(() => evaluateMdp271(input))
})
