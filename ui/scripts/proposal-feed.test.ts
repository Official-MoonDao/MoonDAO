import { expect } from 'chai'
import { lockedTally } from '../lib/project/proposalText'
import { onchainRow, searchProposals, snapshotRow } from '../lib/proposals/proposalFeed'

const snapshot = {
  id: '0x1',
  title: 'MDP-12: Moon rover',
  state: 'closed',
  choices: ['Yes', 'No', 'Abstain'],
  scores: [91, 9, 0],
  scores_total: 100,
  votes: 45,
  start: 1_700_000_000,
}
const project = { MDP: 271, active: 2, quarter: 4, year: 2026 }

describe('proposal feed', () => {
  it('says how a vote ended', () => {
    expect(snapshotRow(snapshot).outcome).to.equal('Yes 91%')
    expect(snapshotRow({ ...snapshot, scores: [0, 0, 0], scores_total: 0 }).outcome).to.equal(
      'No votes'
    )
    expect(snapshotRow({ ...snapshot, scores: [], scores_total: 0 }).outcome).to.equal('No votes')
    expect(snapshotRow({ ...snapshot, state: 'active' })).to.include({
      outcome: 'Open for votes',
      open: true,
    })
    expect(snapshotRow({ ...snapshot, votes: 1 }).details).to.deep.equal(['Nov 14, 2023', '1 vote'])
  })

  it('says where an on-chain proposal stands', () => {
    const at = (active: number, senate = {}) => onchainRow({ ...project, active }, 'EB', senate)
    expect(at(2).outcome).to.equal('Approved')
    expect(at(1, { approved: true, failed: false }).outcome).to.equal('In member vote')
    expect(at(1, { approved: false, failed: false }).outcome).to.equal('In Senate vote')
    expect(at(1, { approved: false, failed: true })).to.include({
      outcome: 'Not approved',
      open: false,
    })
  })

  it("trusts the locked tally over the projects table's failed flag", () => {
    const failed = { ...project, active: 4 }
    const stored = JSON.stringify({
      kind: 'snapshot',
      tally: { passed: true, forPctOfDecided: 75.4 },
    })
    expect(onchainRow(failed, 'EB', {}, lockedTally(stored))).to.deep.include({
      outcome: 'Approved',
      details: ['MDP-271', 'Q4 2026', '75% voted For'],
    })
    expect(onchainRow(failed, 'EB', {}, { passed: false }).outcome).to.equal('Not approved')
    expect(onchainRow(failed, 'EB', {}).outcome).to.equal('Vote closed')
    for (const vote of ['{"1":100}', { '1': 100 }, 'not json', null, { kind: 'snapshot' }]) {
      expect(lockedTally(vote)).to.equal(null)
    }
  })

  it("doesn't guess the stage when the chain couldn't be read", () => {
    expect(onchainRow({ ...project, active: 1 }, 'EB', {})).to.include({
      outcome: 'In progress',
      open: true,
    })
  })

  it('finds a proposal by words or by number', () => {
    const rows = [
      snapshotRow(snapshot),
      snapshotRow({ ...snapshot, id: '0x2', title: 'MDP-120: Budget of 12' }),
      onchainRow(project, 'Executive Branch', { votes: 6, approvals: 2 }),
    ]
    for (const search of ['12', 'mdp12', 'MDP-12', 'rover']) {
      expect(searchProposals(rows, search).map(({ key }) => key)).to.deep.equal(['snapshot-0x1'])
    }
    expect(searchProposals(rows, '271')).to.have.length(1)
    expect(searchProposals(rows, ' ')).to.have.length(3)
  })
})
