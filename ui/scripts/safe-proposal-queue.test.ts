import { expect } from 'chai'
import { ethers } from 'ethers'
import {
  FetchJson,
  MULTI_SEND,
  QueueClient,
  QueueEntry,
  SAFE_TX_TYPES,
  buildSafeTx,
  encodeCall,
  isQueued,
  nextNonce,
  revertData,
  safeTxHash,
  validateQueue,
} from '../lib/safe/proposalQueue'
import { parseArgs, pick, runEntry } from './propose-safe-queue'
import queue from './safe-proposal-queue.json'

const ADMIN_SAFE = '0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB'
const wallet = new ethers.Wallet(`0x${'11'.repeat(32)}`)
// The Admin Safe's nonce 34, read from the Safe service after it executed.
const REAL = {
  call: {
    to: '0x6E464F19e0fEF3DB0f3eF9FD3DA91A297DbFE002',
    method: 'function setDiscount(uint256 _discount)',
    args: ['1000'],
  },
  data: '0xdabd271900000000000000000000000000000000000000000000000000000000000003e8',
  nonce: 34,
  hash: '0xb7e46d046c77cd0571c919b0891d9bcf651741fc7c52bb12de0b6f0592e31d9d',
}
const entries = queue as QueueEntry[]
const entry = (id: string) => entries.find((row) => row.id === id)!

describe('the Safe proposal queue file', () => {
  it('is valid', () => {
    expect(() => validateQueue(entries)).to.not.throw()
  })

  it('encodes the calldata that was reviewed', () => {
    expect(encodeCall(entry('contributions-close-q4-2026').calls[0])).to.equal(
      '0x3f6fff4e0000000000000000000000000000000000000000000000000000000000004f2f'
    )
    expect(encodeCall(entry('treasury-collect-mooney-lp-fees').calls[0])).to.equal(
      '0xfc6f7865' +
        '00000000000000000000000000000000000000000000000000000000000a7843' +
        '000000000000000000000000ce4a1e86a5c47cd677338f53da22a91d85cab2c9' +
        '00000000000000000000000000000000ffffffffffffffffffffffffffffffff'.repeat(2)
    )
  })

  it('sends collected fees back to the Safe that proposes them', () => {
    const collect = entry('treasury-collect-mooney-lp-fees')
    expect((collect.calls[0].args[0] as string[])[1]).to.equal(collect.safe)
  })

  it('needs a check on every ready entry, so a second run cannot repeat it', () => {
    const bare = { ...entry('contributions-close-q4-2026'), checks: [] }
    expect(() => validateQueue([bare])).to.throw('needs a check')
  })

  it('needs a reason on every held entry', () => {
    const bare = { ...entry('bets-new-permit-signer'), reason: undefined }
    expect(() => validateQueue([bare])).to.throw('needs a reason')
  })
})

describe('building a Safe transaction', () => {
  it('hashes like the Safe did for a transaction that executed', () => {
    const tx = buildSafeTx([REAL.call], REAL.nonce)
    expect(tx.data).to.equal(REAL.data)
    expect(safeTxHash(42161, ADMIN_SAFE, tx)).to.equal(REAL.hash)
  })

  it('sends one call directly and several through MultiSendCallOnly', () => {
    const one = buildSafeTx(entry('contributions-close-q4-2026').calls, 3)
    const many = buildSafeTx(entry('prizes-keep-refunds-open').calls, 4)
    expect([one.operation, one.nonce]).to.deep.equal([0, 3])
    expect([many.operation, many.to]).to.deep.equal([1, MULTI_SEND])
  })

  it('queues behind everything that is already waiting', () => {
    const row = { to: ADMIN_SAFE, value: '0', data: '0x', operation: 0 }
    expect(nextNonce(37, [])).to.equal(37)
    expect(
      nextNonce(37, [
        { ...row, nonce: '37' },
        { ...row, nonce: 39 },
      ])
    ).to.equal(40)
  })

  it('recognises a transaction that is already queued, whatever its nonce', () => {
    const tx = buildSafeTx(entry('contributions-close-q4-2026').calls, 40)
    const row = { ...tx, to: tx.to.toLowerCase(), nonce: 37 }
    expect(isQueued([row], tx)).to.equal(true)
    expect(isQueued([{ ...row, data: '0x' }], tx)).to.equal(false)
  })

  it('finds revert data wherever the RPC puts it', () => {
    expect(revertData('0x01')).to.equal('0x01')
    expect(revertData('Reverted 0x01')).to.equal('0x01')
    expect(revertData({ data: '0x01' })).to.equal('0x01')
    expect(revertData(undefined)).to.equal(null)
  })
})

describe('the command line', () => {
  it('sends nothing unless --propose is given', () => {
    expect(parseArgs([])).to.deep.equal({ propose: false, only: [] })
    expect(parseArgs(['--propose', '--only', 'a']).propose).to.equal(true)
  })

  it('refuses arguments and ids it does not know', () => {
    expect(() => parseArgs(['--live'])).to.throw('unknown argument')
    expect(() => parseArgs(['--only'])).to.throw('needs a value')
    expect(() => pick(entries, ['nope'])).to.throw('no entry called nope')
  })
})

describe('running an entry', () => {
  const close = entry('contributions-close-q4-2026')
  const word = (value: number) => ethers.utils.hexZeroPad(ethers.utils.hexlify(value), 32)
  const selector = (method: string) => ethers.utils.id(method).slice(0, 10)

  function fakeNetwork(
    options: {
      cycle?: number
      simulates?: boolean
      delegate?: string
      expiryDate?: string
      pending?: object[]
      wrongHash?: boolean
    } = {}
  ) {
    const posted: any[] = []
    const request: FetchJson = async (url, init) => {
      if (url.startsWith('https://api.safe.global/')) {
        expect(url).to.contain('/tx-service/arb1/')
        if (init) {
          posted.push(JSON.parse(init.body))
          return { status: 201, json: null }
        }
        if (url.includes('/delegates/')) {
          const results = options.delegate
            ? [{ delegate: options.delegate, expiryDate: options.expiryDate ?? null }]
            : []
          return { status: 200, json: { results } }
        }
        return { status: 200, json: { results: options.pending ?? [], next: null } }
      }
      const { method, params } = JSON.parse(init!.body)
      if (method === 'eth_chainId') return { status: 200, json: { result: '0xa4b1' } }
      const data: string = params[0].data
      const answer = (result: string) => ({ status: 200, json: { result } })
      if (data.startsWith(selector('currentCycleId()'))) return answer(word(options.cycle ?? 20264))
      if (data.startsWith(selector('nonce()'))) return answer(word(37))
      if (data.startsWith(selector('simulateAndRevert(address,bytes)'))) {
        const flag = options.simulates === false ? 0 : 1
        const revert = ethers.utils.hexConcat([word(flag), word(0)])
        return { status: 200, json: { error: { message: 'execution reverted', data: revert } } }
      }
      if (data.startsWith(encodeCall(close.calls[0]).slice(0, 10))) {
        return { status: 200, json: { error: { message: 'execution reverted: closed' } } }
      }
      // getTransactionHash: answer with the hash this nonce really has.
      const nonce = Number(
        ethers.BigNumber.from(ethers.utils.hexDataSlice(data, 4 + 9 * 32, 4 + 10 * 32))
      )
      return answer(
        options.wrongHash ? word(1) : safeTxHash(42161, close.safe, buildSafeTx(close.calls, nonce))
      )
    }
    return { client: new QueueClient('arbitrum', request), posted }
  }

  const quiet = () => undefined
  const live = { address: wallet.address, wallet }

  it('proposes a ready entry, signed by the proposer', async () => {
    const { client, posted } = fakeNetwork({ delegate: wallet.address })
    expect(await runEntry(close, client, live, quiet)).to.equal('proposed')
    expect(posted).to.have.length(1)
    const [body] = posted
    const tx = buildSafeTx(close.calls, 37)
    expect(body).to.include({ ...tx, sender: wallet.address })
    expect(body.contractTransactionHash).to.equal(safeTxHash(42161, close.safe, tx))
    expect(
      ethers.utils.verifyTypedData(
        { chainId: 42161, verifyingContract: close.safe },
        SAFE_TX_TYPES,
        tx,
        body.signature
      )
    ).to.equal(wallet.address)
  })

  it('gives two proposals to one Safe different nonces, even if the queue read lags', async () => {
    const { client, posted } = fakeNetwork({ delegate: wallet.address })
    const free = new Map<string, number>()
    await runEntry(close, client, live, quiet, free)
    await runEntry(close, client, live, quiet, free)
    expect(posted.map((body) => body.nonce)).to.deep.equal([37, 38])
  })

  const refusals: [string, Parameters<typeof fakeNetwork>[0], string][] = [
    ['is already done', { cycle: 20271 }, 'done'],
    ['is already queued', { pending: [{ ...buildSafeTx(close.calls, 37) }] }, 'queued'],
    ['would fail', { simulates: false }, 'failed'],
    ['has no proposer on its Safe', { delegate: undefined }, 'not-a-proposer'],
    ['has an expired proposer', { expiryDate: '2026-01-01T00:00:00Z' }, 'not-a-proposer'],
    ['hashes differently on the Safe', { wrongHash: true }, 'failed'],
  ]
  for (const [name, options, outcome] of refusals) {
    it(`sends nothing when the entry ${name}`, async () => {
      const { client, posted } = fakeNetwork({ delegate: wallet.address, ...options })
      expect(await runEntry(close, client, live, quiet)).to.equal(outcome)
      expect(posted).to.deep.equal([])
    })
  }

  it('sends nothing on a dry run', async () => {
    const { client, posted } = fakeNetwork({ delegate: wallet.address })
    expect(await runEntry(close, client, { address: wallet.address }, quiet)).to.equal('ready')
    expect(await runEntry(close, client, null, quiet)).to.equal('ready')
    expect(posted).to.deep.equal([])
  })

  it('never sends a held entry', async () => {
    const { client, posted } = fakeNetwork({ delegate: wallet.address })
    for (const held of entries.filter((row) => row.status === 'hold')) {
      expect(await runEntry(held, client, live, quiet)).to.equal('held')
    }
    expect(posted).to.deep.equal([])
  })
})
