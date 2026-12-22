/// <reference types="node" />
import { expect } from 'chai'
import fs from 'fs'
import path from 'path'
import { waitForReceipt } from '../lib/tableland/waitForReceipt'

const HASH = '0xabc'
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

describe('waitForReceipt', () => {
  const realFetch = globalThis.fetch
  let urls: string[]

  function mockFetch(...replies: (() => Response)[]) {
    urls = []
    globalThis.fetch = (async (url: any) => {
      urls.push(String(url))
      return replies[Math.min(urls.length, replies.length) - 1]()
    }) as typeof fetch
  }
  const wait = (timeout = 1000) =>
    waitForReceipt({ chainId: 42161, transactionHash: HASH, pollInterval: 1, timeout })

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('keeps polling through 404s and network errors until the write is accepted', async () => {
    mockFetch(
      () => reply(404),
      () => {
        throw new Error('offline')
      },
      () => reply(200, { transaction_hash: HASH, table_ids: ['158'] })
    )
    expect(await wait()).to.deep.equal({ status: 'saved' })
    expect(urls).to.have.length(3)
    expect(urls[0]).to.match(/\/api\/v1\/receipt\/42161\/0xabc$/)
  })

  it('reports a rejected write even though the transaction confirmed', async () => {
    const error = 'UNIQUE constraint failed: JOBBOARD_42161_158.id'
    mockFetch(() => reply(200, { transaction_hash: HASH, error }))
    expect(await wait()).to.deep.equal({ status: 'rejected', error })
  })

  it('does not claim success or failure when no receipt appears', async () => {
    mockFetch(() => reply(404))
    expect(await wait(20)).to.deep.equal({ status: 'pending' })
  })
})

describe('TeamJobModal save order', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '../components/subscription/TeamJobModal.tsx'),
    'utf8'
  )

  it('announces only after Tableland accepts the job', () => {
    // One definition, one call, and that call sits in the `saved` branch.
    expect(source.match(/\bannounce\(/g)).to.have.length(2)
    expect(source).to.match(/if \(result\.status === 'saved'\) \{\s*await announce\(jobId, teamId\)/)
    expect(source.match(/await finishSave\(/g)).to.have.length(2)
  })
})
