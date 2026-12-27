import { nextStep, quarterCloses } from '@/lib/dashboard/nextStep'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 27)
const base = {
  phase: 'intake' as const,
  openVotes: 0,
  canVote: true,
  introducing: false,
  pitchClosesAt: now + 19 * DAY,
  now,
}

describe('nextStep', () => {
  it('leads with contributing when nothing is running out', () => {
    expect(nextStep(base)).to.equal('contribute')
  })

  it('leads with the pitch in its last two weeks, and stops once it closes', () => {
    expect(nextStep({ ...base, pitchClosesAt: now + 14 * DAY })).to.equal('pitch')
    expect(nextStep({ ...base, pitchClosesAt: now - 1 })).to.equal('contribute')
  })

  it('puts an open vote first, but only for someone who can cast one', () => {
    const vote = { ...base, phase: 'member' as const, openVotes: 3, introducing: true }
    expect(nextStep(vote)).to.equal('vote')
    expect(nextStep({ ...vote, canVote: false })).to.equal('introduce')
    expect(nextStep({ ...vote, openVotes: 0 })).to.equal('introduce')
  })
})

describe('quarterCloses', () => {
  it('gives the last day of the quarter, and nothing once it is over', () => {
    expect(quarterCloses(20264, now)).to.equal('December 31')
    expect(quarterCloses(20271, now)).to.equal('March 31')
    expect(quarterCloses(20263, now)).to.equal(null)
    expect(quarterCloses(null, now)).to.equal(null)
  })
})
