import { questProgress, type QuestSummary } from '@/lib/xp/useQuestProgress'

const quests = ['a', 'b', 'c'].map((title) => ({ title })) as unknown as QuestSummary[]

describe('questProgress', () => {
  it('puts a quest that is ready to claim ahead of one still to do', () => {
    const p = questProgress(quests, ['open', 'claimed', 'claimable'])
    expect(p.claimable).to.equal(1)
    expect(p.next?.title).to.equal('c')
  })

  it('otherwise offers the first quest not done yet', () => {
    expect(questProgress(quests, ['claimed', 'open', 'open']).next?.title).to.equal('b')
  })

  it('has nothing next once every quest is claimed', () => {
    expect(questProgress(quests, ['claimed', 'claimed', 'claimed']).next).to.equal(null)
  })
})
