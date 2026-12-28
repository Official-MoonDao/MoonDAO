import { expect } from 'chai'
import { GCP_HSM_SIGNER_ADDRESS } from 'const/config'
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
    const tally = {
      passed: true,
      forPctOfDecided: 75.4,
      forVP: 75.4,
      againstVP: 24.6,
      abstainVP: 0,
    }
    const read = (over = {}, address = GCP_HSM_SIGNER_ADDRESS) =>
      lockedTally({
        address,
        vote: JSON.stringify({ kind: 'snapshot', tally: { ...tally, ...over } }),
      })
    expect(onchainRow(failed, 'EB', {}, read())).to.deep.include({
      outcome: 'Approved',
      details: ['MDP-271', 'Q4 2026', '75.4% for'],
    })
    expect(onchainRow(failed, 'EB', {}, read({ abstainVP: 5 })).details[2]).to.equal(
      '75.4% for, not counting abstentions'
    )
    expect(onchainRow(failed, 'EB', {}, read({ passed: false })).outcome).to.equal('Not approved')
    expect(read({}, '0x0000000000000000000000000000000000000001')).to.equal(null)
    expect(onchainRow(failed, 'EB', {}).outcome).to.equal('Vote closed')
    for (const vote of ['{"1":100}', { '1': 100 }, 'not json', null, { kind: 'snapshot' }]) {
      expect(lockedTally({ address: GCP_HSM_SIGNER_ADDRESS, vote })).to.equal(null)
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
    // There is no MDP-2026, so the year in a title counts.
    const budget = { ...rows[1], title: 'MDP-120: Budget for 2026' }
    expect(searchProposals([budget], '2026')).to.have.length(1)
    expect(searchProposals([budget], 'mdp 2026')).to.have.length(0)
    expect(searchProposals(rows, ' ')).to.have.length(3)
  })
})
