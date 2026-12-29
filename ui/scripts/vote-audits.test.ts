import { expect } from 'chai'
import {
  FIRST_MEMBER_VOTE,
  auditQuarters,
  hasMemberVoteAudit,
  hasRecordedPool,
  quarterLabel,
  readQuarter,
} from '../lib/project/voteAudits'

const now = { quarter: 1, year: 2027 }

describe('vote audits', () => {
  it('reads the quarter from the address', () => {
    expect(readQuarter({ quarter: '3', year: '2026' }, now)).to.deep.equal({
      quarter: 3,
      year: 2026,
    })
    expect(readQuarter({ quarter: ['2', '4'], year: ['2025'] }, now)).to.deep.equal({
      quarter: 2,
      year: 2025,
    })
  })

  it('falls back when the address is missing something or makes no sense', () => {
    expect(readQuarter({}, now)).to.deep.equal(now)
    expect(readQuarter({ quarter: '5', year: 'soon' }, now)).to.deep.equal(now)
    expect(readQuarter({ quarter: '1.5', year: '1999' }, now)).to.deep.equal(now)
  })

  it('lists every quarter, newest first, across years', () => {
    expect(auditQuarters(FIRST_MEMBER_VOTE, now, now).map(quarterLabel)).to.deep.equal([
      'Q1 2027',
      'Q4 2026',
      'Q3 2026',
      'Q2 2026',
    ])
  })

  it('adds a linked quarter that is outside the range, in order', () => {
    const older = auditQuarters(FIRST_MEMBER_VOTE, now, { quarter: 4, year: 2025 })
    expect(older.map(quarterLabel).slice(-2)).to.deep.equal(['Q2 2026', 'Q4 2025'])
    const later = auditQuarters(FIRST_MEMBER_VOTE, now, { quarter: 2, year: 2027 })
    expect(quarterLabel(later[0])).to.equal('Q2 2027')
  })

  it('knows which quarters have an audit and a recorded pool', () => {
    expect(hasMemberVoteAudit({ quarter: 2, year: 2026 })).to.equal(true)
    expect(hasMemberVoteAudit({ quarter: 1, year: 2026 })).to.equal(false)
    expect(hasMemberVoteAudit({ quarter: 1, year: 2027 })).to.equal(true)
    expect(hasRecordedPool({ quarter: 1, year: 2026 })).to.equal(true)
    expect(hasRecordedPool({ quarter: 4, year: 2025 })).to.equal(false)
  })
})
