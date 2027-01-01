import { expect } from 'chai'
import { HATS_ADDRESS, USDC_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import {
  createdText,
  roleNumber,
  safeErrorText,
  signatureStatus,
  summarizeTransaction,
  SummarizedTx,
  transactionParameters,
} from './transactionSummary'

const SAFE = '0x1111111111111111111111111111111111111111'
const ALICE = '0x2222222222222222222222222222222222222222'
const BOB = '0x3333333333333333333333333333333333333333'
const OTHER = '0x4444444444444444444444444444444444444444'
const HAT = ethers.BigNumber.from('0x0000002700010002' + '0'.repeat(48)).toString()

const base = { safe: SAFE, to: SAFE, value: '0', data: '0x', nonce: 12, operation: 0 }
/** A call as the Safe service sends it: the real calldata, and the service's reading of it. */
const call = (signature: string, args: unknown[], extra: Partial<SummarizedTx> = {}) => {
  const abi = new ethers.utils.Interface([`function ${signature}`])
  const { name, inputs } = Object.values(abi.functions)[0]
  return {
    ...base,
    data: abi.encodeFunctionData(name, args),
    dataDecoded: {
      method: name,
      parameters: inputs.map((input, i) => ({ name: input.name, value: String(args[i]) })),
    },
    ...extra,
  }
}
const factsOf = (tx: SummarizedTx) =>
  Object.fromEntries(summarizeTransaction(tx).facts.map(({ label, value }) => [label, value]))

describe('summarizeTransaction', () => {
  const transfer = 'transfer(address to, uint256 value)'
  const usdc = { to: USDC_ADDRESSES.arbitrum }

  it('names the recipient of an ETH payment', () => {
    expect(summarizeTransaction({ ...base, to: ALICE, value: '1' })).to.deep.equal({
      kind: 'send',
      title: 'Send',
      facts: [{ label: 'To', value: ALICE }],
    })
  })

  it('names the recipient of a token payment, not the token contract', () => {
    const { kind, facts } = summarizeTransaction(call(transfer, [ALICE, '5'], usdc))
    expect(kind).to.equal('send')
    expect(facts).to.deep.equal([{ label: 'To', value: ALICE }])
  })

  it('reads a token payment the service did not decode', () => {
    const { kind, facts } = summarizeTransaction(
      call(transfer, [ALICE, '5'], { ...usdc, dataDecoded: null })
    )
    expect(kind).to.equal('send')
    expect(facts).to.deep.equal([{ label: 'To', value: ALICE }])
  })

  it('names the contract of a token we do not know, whatever it calls itself', () => {
    expect(factsOf(call(transfer, [ALICE, '5'], { to: OTHER }))['Token contract']).to.equal(OTHER)
  })

  it('shows whose tokens a transferFrom moves', () => {
    const tx = call('transferFrom(address from, address to, uint256 value)', [ALICE, BOB, 5], usdc)
    expect(summarizeTransaction(tx).facts).to.deep.equal([
      { label: 'From', value: ALICE },
      { label: 'To', value: BOB },
    ])
  })

  it('does not take another function named transfer for a payment', () => {
    const tx = call('transfer(uint256 id, address to)', [5, ALICE], { to: OTHER })
    expect(summarizeTransaction(tx)).to.deep.equal({
      kind: 'change',
      title: 'Call “transfer”',
      facts: [{ label: 'Contract', value: OTHER }],
    })
  })

  it('believes the call, not a decoding that disagrees with it', () => {
    const tx = call(transfer, [ALICE, '5'], {
      ...usdc,
      dataDecoded: { method: 'transfer', parameters: [{ value: BOB }, { value: '1' }] },
    })
    expect(factsOf(tx).To).to.equal(ALICE)
  })

  it('says which transaction a rejection cancels', () => {
    const { kind, title, facts } = summarizeTransaction(base)
    expect([kind, title]).to.deep.equal(['cancel', 'Cancel transaction 12'])
    expect(facts).to.deep.equal([])
  })

  it('does not call an empty call to another address a cancellation', () => {
    const { kind, title, facts } = summarizeTransaction({ ...base, to: OTHER })
    expect([kind, title]).to.deep.equal(['change', 'Send 0 ETH'])
    expect(facts).to.deep.equal([{ label: 'To', value: OTHER }])
  })

  it('does not call a contract call a cancellation because of its name', () => {
    expect(summarizeTransaction(call('rejectBid(uint256 id)', [7])).kind).to.equal('change')
  })

  it('says it cannot read a call nobody decoded', () => {
    const { title, facts } = summarizeTransaction({ ...base, to: OTHER, data: '0x12345678' })
    expect(title).to.equal('Transaction we can’t read')
    expect(facts).to.deep.equal([{ label: 'Contract', value: OTHER }])
  })

  it('never calls a delegate call a payment, a cancellation or a signer change', () => {
    for (const tx of [
      { ...base, value: '1' },
      base,
      call(transfer, [ALICE, '5'], usdc),
      call('changeThreshold(uint256 threshold)', [1]),
    ]) {
      const { kind, facts } = summarizeTransaction({ ...tx, operation: 1 })
      expect(kind).to.equal('change')
      expect(facts.map(({ label }) => label)).to.include.members(['Contract', 'Take care'])
    }
  })

  it('shows a fee refund paid from the treasury, even on a cancellation', () => {
    const tx = { ...base, gasPrice: '1', refundReceiver: BOB }
    expect(factsOf(tx)['Also pays']).to.contain(BOB)
    expect(factsOf({ ...tx, gasToken: OTHER })['Also pays']).to.contain(`the token ${OTHER}`)
    expect(factsOf({ ...tx, gasPrice: '0' })).to.deep.equal({})
  })

  it('names the signer being removed, not the one before it in the list', () => {
    const { title, facts } = summarizeTransaction(
      call('removeOwner(address prevOwner, address owner, uint256 _threshold)', [ALICE, BOB, 2])
    )
    expect(title).to.equal('Remove a signer')
    expect(facts).to.deep.equal([
      { label: 'Signer', value: BOB },
      { label: 'Signatures needed after this', value: '2' },
    ])
  })

  it('reads the other signer changes', () => {
    const added = call('addOwnerWithThreshold(address owner, uint256 _threshold)', [ALICE, 3])
    expect(factsOf(added)).to.deep.equal({
      'New signer': ALICE,
      'Signatures needed after this': '3',
    })
    const swapped = call('swapOwner(address prevOwner, address oldOwner, address newOwner)', [
      SAFE,
      ALICE,
      BOB,
    ])
    expect(factsOf(swapped)).to.deep.equal({ 'Current signer': ALICE, 'New signer': BOB })
    expect(factsOf(call('changeThreshold(uint256 _threshold)', [2]))).to.deep.equal({
      'Signatures needed after this': '2',
    })
  })

  it('does not call it a signer change when it goes to another contract', () => {
    const tx = call('changeThreshold(uint256 _threshold)', [1], { to: OTHER })
    expect(summarizeTransaction(tx)).to.deep.equal({
      kind: 'change',
      title: 'Call “changeThreshold”',
      facts: [{ label: 'Contract', value: OTHER }],
    })
  })

  it('tells giving a role from taking it away', () => {
    const hats = { to: HATS_ADDRESS }
    const given = call('mintHat(uint256 _hatId, address _wearer)', [HAT, ALICE], hats)
    expect(summarizeTransaction(given).title).to.equal('Give someone a role')
    expect(factsOf(given)).to.deep.equal({ To: ALICE, 'Role number': '39.1.2' })

    const status =
      'setHatWearerStatus(uint256 _hatId, address _wearer, bool _eligible, bool _standing)'
    for (const [eligible, standing] of [
      [false, true],
      [true, false],
      [false, false],
    ]) {
      const { title } = summarizeTransaction(call(status, [HAT, ALICE, eligible, standing], hats))
      expect(title).to.equal('Take away a role')
    }
    const allowed = summarizeTransaction(call(status, [HAT, ALICE, true, true], hats))
    expect(allowed.title).to.equal('Let someone hold a role')
  })

  it('does not call it a role when it goes to another contract', () => {
    const tx = call('mintHat(uint256 _hatId, address _wearer)', [HAT, ALICE], { to: OTHER })
    expect(summarizeTransaction(tx).title).to.equal('Call “mintHat”')
  })

  it('shows ETH sent along with another call', () => {
    const tx = call('mint()', [], { to: OTHER, value: '100000000000000000' })
    expect(summarizeTransaction(tx).facts).to.deep.equal([
      { label: 'Contract', value: OTHER },
      { label: 'Also sends', value: `0.1 ETH to ${OTHER}` },
    ])
    expect(factsOf(call(transfer, [ALICE, '5'], { ...usdc, value: '1' }))['Also sends']).to.contain(
      'ETH'
    )
  })
})

describe('roleNumber', () => {
  it('writes a role the way the Hats app does', () => {
    expect(roleNumber(HAT)).to.equal('39.1.2')
    expect(roleNumber(ethers.BigNumber.from('0x27' + '0'.repeat(56)).toString())).to.equal('39')
    expect(roleNumber('5')).to.equal('0.0.0.0.0.0.0.0.0.0.0.0.0.0.5')
  })
})

describe('transactionParameters', () => {
  it('shows the calls inside a batch', () => {
    const [batch] = transactionParameters({
      ...base,
      dataDecoded: {
        method: 'multiSend',
        parameters: [{ name: 'transactions', value: '0x00', valueDecoded: [{ to: ALICE }] }],
      },
    })
    expect(batch.label).to.equal('transactions')
    expect(batch.value).to.contain(ALICE)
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

  it('does not ask to retry an amount that will fail again', () => {
    const error = (() => {
      try {
        return ethers.BigNumber.from((8.2 * 1e6).toString())
      } catch (err) {
        return err
      }
    })()
    expect(safeErrorText(error)).to.contain("can't be sent")
  })

  it('leaves the rest to the caller', () => {
    expect(safeErrorText(new Error('execution reverted'))).to.equal(null)
    expect(safeErrorText(undefined)).to.equal(null)
  })
})
