import { expect } from 'chai'
import { goalFromText, missionFromCache, missionStepErrors } from './missionDraft'

const mission = {
  ...missionFromCache(undefined),
  name: 'Moon base',
  tagline: 'A place to stay',
  fundingGoal: '1000.5',
  deadline: '2027-01-10',
}
const context = { teamCount: 1, teamId: '1', logoUri: 'ipfs://x', now: Date.parse('2027-01-01') }

describe('mission draft', () => {
  it('keeps the goal as typed, cents included', () => {
    expect(goalFromText('1,000.5')).to.equal('1000.5')
    expect(goalFromText('$1,000')).to.equal('1000')
    expect(goalFromText(2500)).to.equal('2500')
    expect(goalFromText('1000.')).to.equal('1000.')
    expect(goalFromText('about ten')).to.equal('')
    expect(goalFromText(undefined)).to.equal('')
  })

  it('brings back every field of a saved draft', () => {
    const saved = {
      ...mission,
      infoUri: 'https://example.com',
      socialLink: 'https://example.com/chat',
      refundsEnabled: false,
      timestamp: 1,
    }
    const { timestamp, ...rest } = saved
    expect(missionFromCache(saved)).to.deep.equal(rest)
  })

  it('names each missing field on its own step', () => {
    const empty = missionFromCache(undefined)
    expect(
      Object.keys(missionStepErrors(0, empty, { ...context, teamCount: 0, logoUri: undefined }))
    ).to.deep.equal(['team', 'name', 'tagline', 'logo'])
    expect(Object.keys(missionStepErrors(1, empty, context))).to.deep.equal([
      'fundingGoal',
      'deadline',
    ])
    expect(Object.keys(missionStepErrors(2, empty, context))).to.deep.equal(['description'])
    expect(missionStepErrors(0, mission, context)).to.deep.equal({})
    expect(missionStepErrors(1, mission, context)).to.deep.equal({})
  })

  it('asks for a deadline more than a day away', () => {
    const now = new Date('2027-01-09T23:59:59').getTime()
    expect(missionStepErrors(1, mission, { ...context, now }).deadline).to.be.a('string')
    expect(missionStepErrors(1, mission, { ...context, now: now - 1000 })).to.deep.equal({})
  })
})
