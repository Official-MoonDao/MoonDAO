import { expect } from 'chai'
import {
  lockedTally,
  projectOutcome,
  proposalField,
  proposalText,
  webLink,
} from '../lib/project/proposalText'
import { GCP_HSM_SIGNER_ADDRESS } from '../const/config'

describe('proposal text', () => {
  it('starts at the abstract', () => {
    for (const heading of ['## Abstract', '# **Abstract**', '**Abstract**', 'Abstract']) {
      const body = `# Rover\n\nAuthor: Ada\n\n${heading}\n\nWe build it.`
      expect(proposalText(body, 'Rover')).to.equal(`${heading}\n\nWe build it.`)
    }
  })

  it('drops the title, author and date when there is no abstract heading', () => {
    const body =
      '# Untitled\n\nMoon *Rover*\n\n**Author: Ada**\nDate: May 1\n\nWe build it.\n\nMoon Rover'
    expect(proposalText(body, 'Moon Rover')).to.equal('We build it.\n\nMoon Rover')
  })

  it("keeps the author's own opening heading", () => {
    expect(proposalText('# Rover\n\n# Summary\n\nWe build it.', 'Rover')).to.equal(
      '# Summary\n\nWe build it.'
    )
    expect(proposalText('# MDP-12: Rover\n\nWe build it.', 'Rover')).to.equal('We build it.')
    expect(proposalText('# Summary\n\nWe build it.', '')).to.equal('# Summary\n\nWe build it.')
  })

  it('trusts only a result that the server stored', () => {
    const tally = {
      passed: true,
      forPctOfDecided: 91.1,
      forVP: 98,
      againstVP: 9,
      abstainVP: 0,
    }
    const vote = { kind: 'snapshot', tally }
    expect(lockedTally({ address: GCP_HSM_SIGNER_ADDRESS, vote })).to.deep.equal(tally)
    expect(
      lockedTally({ address: GCP_HSM_SIGNER_ADDRESS, vote: JSON.stringify(vote) })
    ).to.deep.equal(tally)
    expect(lockedTally({ address: `0x${'1'.repeat(40)}`, vote })).to.equal(null)
    expect(lockedTally({ address: GCP_HSM_SIGNER_ADDRESS, vote: { '1': 100 } })).to.equal(null)
    expect(lockedTally({ address: GCP_HSM_SIGNER_ADDRESS, vote: '{' })).to.equal(null)
  })

  it('keeps a long section that comes before the abstract', () => {
    const revisions = 'Changed the fee. '.repeat(120)
    const body = `# Rover\n\n${revisions}\n\n# **Abstract**\n\nWe build it.`
    expect(proposalText(body, 'Rover')).to.contain('Changed the fee.')
  })

  it('copes with a missing body', () => {
    expect(proposalText(undefined, 'Rover')).to.equal('')
    expect(proposalField(undefined, 'Date')).to.equal(null)
  })

  it('reads the author and date, bold or not', () => {
    expect(proposalField('**Author:** Ada, Bea', 'Author')).to.equal('Ada, Bea')
    expect(proposalField('**Date: January 21st, 2026**', 'Date')).to.equal('January 21st, 2026')
    expect(proposalField('Date: April 16 2026', 'Date')).to.equal('April 16 2026')
  })

  it('says what came of it', () => {
    expect(projectOutcome(0, 'Archived', true)).to.equal('Completed')
    expect(projectOutcome(2, 'Approved', true)).to.equal('Active')
    expect(projectOutcome(2, 'Approved', false)).to.equal('Approved')
    expect(projectOutcome(4, 'Cancelled', true)).to.equal('Not approved')
    expect(projectOutcome(1, 'Voting', true)).to.equal('In member vote')
    // Some passed governance votes are stored as failed.
    expect(projectOutcome(4, 'Cancelled', false, true)).to.equal('Approved')
    expect(projectOutcome(4, 'Cancelled', false, false)).to.equal('Not approved')
    expect(projectOutcome(4, 'Cancelled', false)).to.equal('Vote closed')
    // The proposal didn't load, so it could be either kind.
    expect(projectOutcome(4, 'Cancelled', undefined)).to.equal('Vote closed')
    expect(projectOutcome(0, 'Archived', undefined)).to.equal('Closed')
  })

  it('only links to web addresses', () => {
    expect(webLink(' https://docs.google.com/x ')).to.equal('https://docs.google.com/x')
    for (const bad of ["'", '', 'javascript:1', 'ipfs://x', undefined]) {
      expect(webLink(bad)).to.equal('')
    }
  })
})
