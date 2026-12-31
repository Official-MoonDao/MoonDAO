import assert from 'assert'
import { cardTitle } from '../lib/contributions/cardTitle'
import { matchupKey } from '../lib/contributions/matchupKeys'
import type { Standing } from '../lib/contributions/matchups'
import { pickRate, standingText } from '../lib/contributions/standingText'
import { webLinks } from '../lib/contributions/workLinks'

const standing = (values: Partial<Standing>): Standing => ({
  card: { id: '1', title: '', areas: [], description: '', links: [], submittedAt: null },
  wins: 7,
  matchups: 12,
  voters: 4,
  winRate: 7 / 12,
  flags: 0,
  share: 0.1,
  status: 'paid',
  ...values,
})
const minimums = { minMatchups: 5, minVoters: 3 }

describe('contribution lists', () => {
  it('finds the web addresses in what people typed', () => {
    assert.deepEqual(webLinks(['example.com/talk']), [
      { href: 'https://example.com/talk', host: 'example.com' },
    ])
    assert.deepEqual(
      webLinks(['see https://www.a.org/x, http://b.io and a.org']).map(({ host }) => host),
      ['a.org', 'b.io', 'a.org']
    )
    assert.deepEqual(webLinks(['javascript:alert(1)', 'N/A', 'me@example.com', '']), [])
  })

  it('says how a submission is doing, or what it needs', () => {
    assert.equal(standingText(standing({}), minimums), '12 comparisons')
    assert.equal(pickRate(standing({})), '58%')
    assert.equal(
      standingText(standing({ status: 'cut', flags: 1 }), minimums),
      '12 comparisons. Below the cutoff. Flagged once'
    )
    const early = standing({ status: 'needs-votes', matchups: 4, voters: 2 })
    assert.equal(standingText(early, minimums), 'Needs 1 more comparison')
    assert.equal(pickRate(early), undefined)
    assert.equal(
      standingText(standing({ status: 'needs-votes', matchups: 6, voters: 1 }), minimums),
      'Needs 2 more people to compare it'
    )
  })

  it('names older submissions by how their description starts', () => {
    assert.equal(cardTitle({ title: ' Rover talk ', description: 'x' }), 'Rover talk')
    assert.equal(cardTitle({ title: '', description: 'Spoke at\na school.' }), 'Spoke at a school.')
    const long = cardTitle({ title: '', description: 'word '.repeat(40) })
    assert.ok(long.length <= 91 && long.endsWith('word…'))
  })
})

describe('comparison keys', () => {
  const press = (key: string, held = {}) =>
    matchupKey({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      repeat: false,
      ...held,
    })

  it('picks with the arrows, N and S', () => {
    assert.deepEqual(
      ['ArrowLeft', 'ArrowRight', 'n', 'S', 'x'].map((key) => press(key)),
      ['left', 'right', 'neither', 'skip', null]
    )
  })

  it('leaves browser shortcuts and held keys alone', () => {
    assert.equal(press('s', { ctrlKey: true }), null)
    assert.equal(press('n', { metaKey: true }), null)
    assert.equal(press('ArrowLeft', { altKey: true }), null)
    assert.equal(press('ArrowRight', { repeat: true }), null)
  })
})
