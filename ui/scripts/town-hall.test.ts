import assert from 'assert'
import { callTimes, nextTownHall, timeUntil } from '../lib/townhall/schedule'
import { getPreviewText, plainText } from '../lib/townhall/utils'

const next = (iso: string) => {
  const { start, live } = nextTownHall(Date.parse(iso))
  return `${start.toISOString().slice(0, 16)}${live ? ' live' : ''}`
}

describe('town hall schedule', () => {
  it('is Thursday at 2 PM Central, winter and summer', () => {
    assert.equal(next('2026-12-28T12:00:00Z'), '2026-12-31T20:00')
    assert.equal(next('2026-07-06T12:00:00Z'), '2026-07-09T19:00')
  })

  it('stays on today just after midnight in Chicago', () => {
    assert.equal(next('2026-12-31T06:30:00Z'), '2026-12-31T20:00')
  })

  it('stays on the current call until it ends', () => {
    assert.equal(next('2026-12-31T20:30:00Z'), '2026-12-31T20:00 live')
    assert.equal(next('2026-12-31T21:00:00Z'), '2027-01-07T20:00')
  })

  it('uses the right offset for a call after the clocks change', () => {
    assert.equal(next('2026-03-06T12:00:00Z'), '2026-03-12T19:00')
    assert.equal(next('2026-10-30T12:00:00Z'), '2026-11-05T20:00')
  })

  it('names the day for visitors whose call falls on another one', () => {
    const start = new Date('2026-12-31T20:00:00Z')
    assert.deepEqual(callTimes(start, 'America/Chicago'), {
      central: '2:00 PM CST',
      local: undefined,
    })
    assert.equal(callTimes(start, 'Europe/Paris').local, '9:00 PM GMT+1')
    assert.match(callTimes(start, 'Asia/Tokyo').local!, /^Friday.*5:00 AM GMT\+9$/)
  })

  it('says how long is left', () => {
    assert.equal(timeUntil(3 * 86400000 + 4 * 3600000), '3 days 4 hours')
    assert.equal(timeUntil(3600000 + 60000), '1 hour 1 minute')
    assert.equal(timeUntil(86400000 + 5 * 60000), '1 day')
    assert.equal(timeUntil(5000), '1 minute')
  })
})

describe('town hall summary text', () => {
  it('keeps words apart and decodes characters', () => {
    assert.equal(plainText('<h2>R&amp;D</h2><p>Frank&#39;s <b>trip</b></p>'), "R&D Frank's trip")
    assert.equal(getPreviewText('<h2>Key topics</h2><p>One.</p><p>Two.</p>'), 'One. Two.')
  })

  it('decodes once', () => {
    assert.equal(plainText('&amp;lt;b&amp;gt;'), '&lt;b&gt;')
  })
})
