import { shouldShowTeamsSection } from '@/lib/dashboard/shouldShowTeamsSection'

describe('shouldShowTeamsSection', () => {
  it('returns false when user has no teams', () => {
    expect(shouldShowTeamsSection([], false)).to.be.false
  })

  it('returns false when userTeams is undefined and not loading', () => {
    expect(shouldShowTeamsSection(undefined, false)).to.be.false
  })

  it('returns true when user has at least one team', () => {
    expect(shouldShowTeamsSection([{ teamId: '1', hats: [] }], false)).to.be.true
  })

  it('returns true while teams are loading', () => {
    expect(shouldShowTeamsSection(undefined, true)).to.be.true
  })
})
