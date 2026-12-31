import { expect } from 'chai'
import { arbitrum, sepolia } from '@/lib/rpc/chains'
import queryTable from './queryTable'

describe('queryTable', () => {
  const realFetch = globalThis.fetch
  const realKey = process.env.TABLELAND_PRIVATE_KEY
  let requests: string[] = []
  let replies: (() => Response)[] = []

  beforeEach(() => {
    requests = []
    replies = []
    // A funded server wallet, as in production. Reads must not give it to the SDK.
    process.env.TABLELAND_PRIVATE_KEY = `0x${'1'.repeat(64)}`
    globalThis.fetch = (async (input: any) => {
      requests.push(decodeURIComponent(String(input?.url ?? input)))
      return replies.shift()?.() ?? Response.json([{ id: 7 }])
    }) as typeof fetch
  })

  afterEach(() => {
    globalThis.fetch = realFetch
    if (realKey === undefined) delete process.env.TABLELAND_PRIVATE_KEY
    else process.env.TABLELAND_PRIVATE_KEY = realKey
  })

  it('reads rows with one request to the chain’s gateway', async () => {
    expect(await queryTable(arbitrum, 'SELECT id FROM T_42161_1')).to.deep.equal([{ id: 7 }])
    await queryTable(sepolia, 'SELECT id FROM T_11155111_1')
    expect(requests).to.have.length(2)
    expect(requests[0]).to.match(/select id from T_42161_1/i)
    expect(new URL(requests[0]).origin).to.equal('https://tableland.moondao.com')
  })

  // `/api/tableland/query` passes on whatever statement a visitor sends.
  for (const statement of [
    'INSERT INTO T_42161_1 (id) VALUES (1)',
    'UPDATE T_42161_1 SET id = 2',
    'DELETE FROM T_42161_1',
    'CREATE TABLE t_42161 (id int)',
  ]) {
    it(`refuses to run: ${statement}`, async () => {
      let refused: any
      await queryTable(arbitrum, statement).catch((error) => (refused = error))
      expect(String(refused?.message)).to.match(/ethereum provider/)
    })
  }

  it('waits and tries again when the gateway is rate limited', async () => {
    const limited = () => Response.json({ message: 'Too Many Requests' }, { status: 429 })
    replies = [limited, limited]
    expect(await queryTable(arbitrum, 'SELECT id FROM T_42161_1', 3, 1)).to.deep.equal([{ id: 7 }])
    expect(requests).to.have.length(3)
  })
})
