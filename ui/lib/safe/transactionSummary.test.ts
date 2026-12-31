import { expect } from 'chai'
import {
  createdText,
  safeErrorText,
  signatureStatus,
  summarizeTransaction,
} from './transactionSummary'

const SAFE = '0x1111111111111111111111111111111111111111'
const ALICE = '0x2222222222222222222222222222222222222222'
const BOB = '0x3333333333333333333333333333333333333333'
const call = (method: string, values: unknown[], extra = {}) => ({
  to: SAFE,
  value: '0',
  data: '0x12345678',
  nonce: 12,
  dataDecoded: { method, parameters: values.map((value) => ({ value })) },
  ...extra,
})

describe('summarizeTransaction', () => {
  it('names the recipient of an ETH payment', () => {
    const tx = { to: ALICE, value: '1', data: '0x', nonce: 3 }
    expect(summarizeTransaction(tx)).to.deep.equal({
      kind: 'send',
      title: 'Send',
      facts: [{ label: 'To', value: ALICE }],
    })
  })

  it('names the recipient of a token payment, not the token contract', () => {
    const { kind, facts } = summarizeTransaction(call('transfer', [ALICE, '5']))
    expect(kind).to.equal('send')
    expect(facts).to.deep.equal([{ label: 'To', value: ALICE }])
  })

  it('shows whose tokens a transferFrom moves', () => {
    const { facts } = summarizeTransaction(call('transferFrom', [ALICE, BOB, '5']))
    expect(facts).to.deep.equal([
      { label: 'From', value: ALICE },
      { label: 'To', value: BOB },
    ])
  })

  it('says which transaction a rejection cancels', () => {
    const { kind, title } = summarizeTransaction({ to: SAFE, value: '0', data: '0x', nonce: 12 })
    expect(kind).to.equal('cancel')
    expect(title).to.equal('Cancel transaction 12')
  })

  it('does not call a contract call a cancellation because of its name', () => {
    expect(summarizeTransaction(call('rejectBid', ['7'])).kind).to.equal('change')
  })

  it('names the signer being removed, not the one before it in the list', () => {
    const { title, facts } = summarizeTransaction(call('removeOwner', [ALICE, BOB, '2']))
    expect(title).to.equal('Remove a signer')
    expect(facts).to.deep.equal([
      { label: 'Signer', value: BOB },
      { label: 'Signatures needed after this', value: '2' },
    ])
  })

  it('tells giving a role from taking it away', () => {
    expect(summarizeTransaction(call('mintHat', ['99', ALICE])).facts).to.deep.equal([
      { label: 'To', value: ALICE },
    ])
    for (const eligible of [false, 'false', 'False']) {
      const removal = call('setHatWearerStatus', ['99', ALICE, eligible, true])
      expect(summarizeTransaction(removal).title).to.equal('Take away a team role')
    }
  })

  it('shows ETH sent along with another call', () => {
    const tx = call('mint', [], { value: '100000000000000000' })
    expect(summarizeTransaction(tx).facts).to.deep.equal([
      { label: 'Contract', value: SAFE },
      { label: 'Also sends', value: '0.1 ETH' },
    ])
  })
})

describe('signatureStatus', () => {
  it('counts what is still needed', () => {
    expect(signatureStatus(1, 3)).to.equal('1 of 3. 2 more needed.')
    expect(signatureStatus(0, 1)).to.equal('0 of 1. 1 more needed.')
  })

  it('never asks for fewer than none', () => {
    expect(signatureStatus(4, 3)).to.equal('4 of 3. Fully signed.')
  })
})

describe('createdText', () => {
  it('says what happens next', () => {
    expect(createdText(3)).to.contain('2 more signatures')
    expect(createdText(1)).to.contain('Execute it')
    expect(createdText(0)).to.equal('Created and signed by you.')
  })
})

describe('safeErrorText', () => {
  it('tells an empty treasury from a wallet without gas', () => {
    expect(safeErrorText(new Error('Insufficient ETH balance. Required: 2'))).to.contain('treasury')
    expect(safeErrorText(new Error('insufficient funds for gas * price'))).to.contain('fee')
  })

  it('never says a slow transaction failed', () => {
    const text = safeErrorText(new Error('Transaction timed out waiting for confirmation'))
    expect(text).to.contain('may still go through')
  })

  it('leaves the rest to the caller', () => {
    expect(safeErrorText(new Error('execution reverted'))).to.equal(null)
    expect(safeErrorText(undefined)).to.equal(null)
  })
})
