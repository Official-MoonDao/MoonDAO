/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { JOIN_FAQ, PEOPLE_TO_MEET } from 'const/joinBenefits'
import { FEATURED_CITIZEN_ROLES, FEATURED_CITIZENS } from 'const/whitelist'
import { paidRoles } from '../lib/home/openRoles'
import { joinHref } from '../lib/layout/joinHref'

const NOW = 1_800_000_000
const job = (id: number, metadata: unknown, endTime = NOW + 100) =>
  ({ id, title: `Role ${id}`, endTime, metadata } as any)

describe('/join benefits', () => {
  it('sends Join to the benefits page, and from there to the checkout', () => {
    assert.strictEqual(joinHref('/'), '/join')
    assert.strictEqual(joinHref('/jobs'), '/join')
    assert.strictEqual(joinHref('/join'), '/citizen')
  })

  it('shows at most three open roles, each with its pay', () => {
    const paid = JSON.stringify({ v: 1, compensation: '$17 / hour' })
    const roles = paidRoles(
      [
        job(6, paid),
        job(5, ''),
        job(4, paid, NOW - 1),
        job(3, { v: 1, compensation: '$20 / hour' }),
        job(2, paid),
        job(1, paid),
      ],
      NOW
    )
    assert.deepStrictEqual(
      roles.map(({ id }) => id),
      [6, 3, 2]
    )
    assert.strictEqual(roles[1].pay, '$20 / hour')
    assert.deepStrictEqual(paidRoles([], NOW), [])
  })

  it('has a role for every Citizen it introduces', () => {
    for (const { id } of PEOPLE_TO_MEET) {
      assert.ok(FEATURED_CITIZENS.includes(id), String(id))
      assert.ok(FEATURED_CITIZEN_ROLES[id], String(id))
    }
  })

  it('is straight about rewards, votes and grants', () => {
    const answers = JOIN_FAQ.map(({ answer }) => answer).join(' ')
    assert.match(answers, /Citizenship alone does not give you a vote/)
    assert.match(answers, /Membership does not guarantee a grant/)
    assert.match(answers, /Some people get more than the average and some get less/)
  })
})
