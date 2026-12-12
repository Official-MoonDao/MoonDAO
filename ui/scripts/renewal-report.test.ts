import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renewalWindow, summarizeRenewals } from '../lib/subscription/renewalReport'

const day = 86_400n
const utc = (date: string) => BigInt(Date.parse(date) / 1000)
const asOf = utc('2026-12-12T12:00:00Z')
const window = renewalWindow(asOf, '2026-10-01')
const expiry = utc('2026-10-10')
const future = utc('2027-01-01')
const update = (tokenId: bigint, expiration: bigint, timestamp = expiry - 365n * day) => ({
  tokenId,
  expiration,
  timestamp,
})

test('includes only full UTC expiry dates with 30 days of follow-up', () => {
  assert.equal(window.from, utc('2026-10-01'))
  assert.equal(window.until, utc('2026-11-12'))
  assert.equal(renewalWindow(asOf).from, window.until - 90n * day)
  assert.throws(() => renewalWindow(asOf, '2026-11-12'))
  assert.throws(() => renewalWindow(asOf, '2026-02-30'))
  const result = summarizeRenewals(
    [
      update(1n, window.from - 1n),
      update(2n, window.from),
      update(3n, window.until - 1n),
      update(4n, window.until),
    ],
    window
  )
  assert.equal(result.mature.expiries, 2)
  assert.equal(result.mature.extensionRatePercent, 0)
})

test('splits early extensions, on-time winbacks, late returns and still-lapsed expiries', () => {
  const result = summarizeRenewals(
    [
      ...[0n, 1n, 2n, 3n, 4n].map((id) => update(id, expiry)),
      update(0n, future, expiry - 1n),
      update(1n, future, expiry),
      update(2n, future, expiry + 30n * day),
      update(3n, future, expiry + 30n * day + 1n),
      update(4n, future, asOf + 1n),
    ],
    window
  )
  assert.deepEqual(result.mature, {
    expiries: 5,
    earlyExtensions: 1,
    winbacksWithin30Days: 2,
    extendedByDay30: 3,
    extensionRatePercent: 60,
    laterWinbacks: 1,
    notExtended: 1,
  })
  assert.equal(result.unexpired, 4)
})

test('counts successive distinct opportunities once each, but current tokens only once', () => {
  const result = summarizeRenewals(
    [
      update(0n, expiry),
      update(0n, expiry),
      update(0n, expiry + day, expiry - 1n),
      update(0n, future, expiry - 1n),
      update(0n, future + 365n * day, expiry),
    ],
    window
  )
  assert.equal(result.tokensObserved, 1)
  assert.equal(result.unexpired, 1)
  assert.equal(result.mature.expiries, 2)
  assert.equal(result.mature.earlyExtensions, 2)
  assert.equal(result.upcoming.nextThreeFullMonths, 0)
  assert.throws(() => summarizeRenewals([update(1n, future), update(1n, expiry)], window))
})

test('uses strict validity and nonoverlapping UTC month boundaries across the year', () => {
  const result = summarizeRenewals(
    [
      update(0n, asOf),
      update(1n, asOf + 1n),
      update(2n, future),
      update(3n, asOf + 30n * day),
      update(4n, asOf + 30n * day + 1n),
      update(5n, utc('2027-04-01') - 1n),
      update(6n, utc('2027-04-01')),
    ],
    window
  )
  assert.equal(result.unexpired, 6)
  assert.equal(result.mature.extensionRatePercent, null)
  assert.deepEqual(result.upcoming, {
    next30Days: 3,
    byUtcMonth: { '2026-12': 1, '2027-01': 3, '2027-02': 0, '2027-03': 1 },
    nextThreeFullMonths: 4,
  })
})

test('isolates identical token IDs across contracts and serializes only aggregates', () => {
  const id = 9876543210123456789n
  const citizens = summarizeRenewals([update(id, expiry)], window)
  const teams = summarizeRenewals([update(id, future)], window)
  assert.equal(citizens.unexpired, 0)
  assert.equal(teams.unexpired, 1)
  assert.equal(teams.mature.expiries, 0)
  assert.doesNotMatch(JSON.stringify({ citizens, teams }), /9876543210123456789|tokenId|0x/)
})
