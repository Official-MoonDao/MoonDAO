import { expect } from 'chai'
import {
  DAY_SECONDS,
  buildRenewalPipeline,
  daysUntil,
  expiryClusters,
  expiryPhrase,
  outreachDraft,
  parseMembershipKind,
  parseTokenId,
  renewalStage,
  teamRenewalDigest,
  trimEth,
  type MembershipTerm,
} from '../lib/subscription/renewalPipeline'

const NOW = Date.UTC(2026, 11, 28) / 1000
const at = (days: number) => NOW + days * DAY_SECONDS

function team(tokenId: string, days: number | null, extra: Partial<MembershipTerm> = {}) {
  return {
    kind: 'team' as const,
    tokenId,
    name: `Team ${tokenId}`,
    expiresAt: days == null ? null : at(days),
    yearEth: 0.36,
    ...extra,
  }
}

describe('renewal pipeline', () => {
  it('puts every boundary in exactly one stage', () => {
    expect(renewalStage(at(90) + 1, NOW)).to.equal('active')
    expect(renewalStage(at(90), NOW)).to.equal('upcoming')
    expect(renewalStage(at(30) + 1, NOW)).to.equal('upcoming')
    expect(renewalStage(at(30), NOW)).to.equal('due')
    expect(renewalStage(NOW + 1, NOW)).to.equal('due')
    expect(renewalStage(NOW, NOW)).to.equal('grace')
    expect(renewalStage(at(-30), NOW)).to.equal('grace')
    expect(renewalStage(at(-30) - 1, NOW)).to.equal('lapsed')
  })

  it('never calls a live membership expired, or an expired one live', () => {
    expect(daysUntil(NOW + 60, NOW)).to.equal(1)
    expect(daysUntil(NOW - 60, NOW)).to.equal(-1)
    expect(expiryPhrase(daysUntil(NOW + 60, NOW))).to.equal('expires within a day')
    expect(expiryPhrase(daysUntil(NOW - 60, NOW))).to.equal('expired in the last day')
    expect(expiryPhrase(daysUntil(at(-3), NOW))).to.equal('expired 3 days ago')
  })

  it('counts unread and unpriced memberships instead of hiding them', () => {
    const pipeline = buildRenewalPipeline(
      [
        team('1', null),
        team('2', 10, { yearEth: null }),
        team('3', 10),
        team('4', 0 - NOW / DAY_SECONDS),
      ],
      NOW
    )
    expect(pipeline.unreadCount).to.equal(1)
    expect(pipeline.noTermCount).to.equal(1)
    expect(pipeline.unpricedCount).to.equal(1)
    const due = pipeline.totals.find((total) => total.stage === 'due')
    expect(due).to.deep.include({ count: 2, payingCount: 1, eth: 0.36 })
  })

  it('leaves free members out of the paying count', () => {
    const { totals } = buildRenewalPipeline([team('1', 5, { yearEth: 0 }), team('2', 5)], NOW)
    expect(totals.find((total) => total.stage === 'due')).to.deep.include({
      count: 2,
      payingCount: 1,
    })
  })

  it('lists the most urgent first and the freshest lapse first', () => {
    const { rows } = buildRenewalPipeline(
      [team('1', 200), team('2', -5), team('3', 20), team('4', 3), team('5', -2), team('6', -90)],
      NOW
    )
    expect(rows.map((row) => row.tokenId)).to.deep.equal(['4', '3', '5', '2', '6', '1'])
  })

  it('spots many renewals falling on one day', () => {
    const { rows } = buildRenewalPipeline(
      [team('1', 47), team('2', 47), team('3', 47), team('4', 50)],
      NOW
    )
    expect(expiryClusters(rows)).to.have.length(1)
    expect(expiryClusters(rows)[0]).to.include({ date: '2027-02-13', count: 3 })
  })

  it('accepts Team 0 and rejects anything that is not a plain id', () => {
    expect(parseTokenId('0')).to.equal('0')
    expect(parseTokenId('25')).to.equal('25')
    for (const bad of [
      '',
      '01',
      '-1',
      '1.5',
      '1e3',
      '1;DROP',
      '1 OR 1=1',
      undefined,
      ['1'],
      '9999999999',
    ]) {
      expect(parseTokenId(bad), String(bad)).to.equal(null)
    }
    expect(parseMembershipKind('team')).to.equal('team')
    expect(parseMembershipKind('project')).to.equal(null)
  })

  it('writes a draft that matches the member’s state', () => {
    const base = { kind: 'team' as const, name: 'LunCo', expiresAt: at(47) }
    const live = outreachDraft({ ...base, daysLeft: 47 }, 'https://x.test/renew/team/12')
    expect(live).to.contain('runs through February 13, 2027')
    expect(live).to.contain('https://x.test/renew/team/12')
    const over = outreachDraft({ ...base, expiresAt: at(-4), daysLeft: -4 }, 'u')
    expect(over).to.contain('expired on')
    const trial = outreachDraft(
      { kind: 'citizen', name: '', expiresAt: at(3), daysLeft: 3, freeMonth: true },
      'u'
    )
    expect(trial).to.match(/^Hi,/)
    expect(trial).to.contain('free month')
    expect(trial).not.to.contain('Citizenship runs through')
  })
})

describe('Team renewal digest', () => {
  it('is silent when nothing is due', () => {
    expect(
      teamRenewalDigest(buildRenewalPipeline([team('1', 200)], NOW), 'https://m.test', 1500)
    ).to.equal(null)
  })

  it('still speaks up when expiries could not be read', () => {
    const note = teamRenewalDigest(
      buildRenewalPipeline([team('1', null)], NOW),
      'https://m.test',
      null
    )
    expect(note).to.contain('1 could not be read')
  })

  it('totals only what is due and links to the admin page', () => {
    const note = teamRenewalDigest(
      buildRenewalPipeline([team('1', 47), team('2', -3), team('3', 75), team('4', -80)], NOW),
      'https://m.test',
      1500
    )!
    expect(note).to.contain('2 due within 60 days')
    expect(note).to.contain('0.72 ETH (about $1,080)')
    expect(note).to.contain('https://m.test/admin/renewals')
    expect(note).not.to.contain('Team 3')
    expect(note).not.to.contain('Team 4')
  })

  it('strips Discord formatting and stays inside the message limit', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      team(String(i + 1), 10, { name: `@everyone **[x](http://evil.test)** ${'n'.repeat(90)}` })
    )
    const note = teamRenewalDigest(buildRenewalPipeline(many, NOW), 'https://m.test', 1500)!
    expect(note.length).to.be.lessThan(2000)
    expect(note).not.to.contain('@everyone')
    expect(note).not.to.contain('](http')
    expect(note).to.match(/…and \d+ more/)
  })
})

describe('Team names in the digest', () => {
  const digest = (extra: Partial<MembershipTerm>) =>
    teamRenewalDigest(buildRenewalPipeline([team('7', 10, extra)], NOW), 'https://m.test', null)!

  it('cannot add links or fake lines', () => {
    const note = digest({ name: 'https://evil.test\n• Fake Team: paid' })
    expect(note).not.to.contain('https://evil')
    expect(note.split('\n')).to.have.length(3)
  })

  it('never posts a private name', () => {
    const note = digest({ name: 'Hidden Co', isPrivate: true })
    expect(note).not.to.contain('Hidden')
    expect(note).to.contain('Team 7')
  })

  it('stays silent for a canceled membership', () => {
    const canceled = buildRenewalPipeline([{ ...team('7', 10), expiresAt: 0 }], NOW)
    expect(teamRenewalDigest(canceled, 'https://m.test', null)).to.equal(null)
  })
})

describe('trimEth', () => {
  it('formats amounts for people', () => {
    expect(trimEth(0.36)).to.equal('0.36')
    expect(trimEth(4.68)).to.equal('4.68')
    expect(trimEth(10)).to.equal('10')
    expect(trimEth(0)).to.equal('0')
    expect(trimEth(Number.NaN)).to.equal('0')
  })
})
