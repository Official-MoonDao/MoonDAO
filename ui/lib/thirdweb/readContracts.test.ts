import { expect } from 'chai'
import { encodeAbiParameters } from 'viem'

process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID ||= 'unit-test-client'
// Required after the client id is set: the thirdweb client is built on import.
const { readContracts } = require('./readContracts') as typeof import('./readContracts')

const CONTRACT = '0x1111111111111111111111111111111111111111'
const OWNER = '0x08B3e694caA2F1fcF8eF71095CED1326f3454B89'
const HAT_ID = BigInt(2) ** BigInt(200) + BigInt(7)

const view = (name: string, inputs: string[], output: string) => ({
  type: 'function',
  name,
  stateMutability: 'view',
  inputs: inputs.map((type, i) => ({ name: `arg${i}`, type })),
  outputs: [{ name: '', type: output }],
})
const abi = [
  view('hatOf', ['uint256'], 'uint256'),
  view('ownerOf', ['uint256'], 'address'),
  view('isManager', ['uint256', 'address'], 'bool'),
]
const read = (method: string, params: any[]) => ({
  contractAddress: CONTRACT,
  method,
  params,
  abi,
})

describe('readContracts', () => {
  const originalFetch = globalThis.fetch
  let respond: (index: number) => { result?: string; error?: unknown }
  let requestHeaders: Headers[]

  beforeEach(() => {
    requestHeaders = []
    let index = 0
    globalThis.fetch = (async (input: any, init?: RequestInit) => {
      const request = new Request(input, init)
      requestHeaders.push(request.headers)
      const body = JSON.parse(await request.text())
      const calls = Array.isArray(body) ? body : [body]
      const replies = calls.map((call: any) => ({
        jsonrpc: '2.0',
        id: call.id,
        ...respond(index++),
      }))
      return new Response(JSON.stringify(Array.isArray(body) ? replies : replies[0]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('keeps the shape Engine returned: decimal strings, booleans, checksummed addresses', async () => {
    const replies = [
      encodeAbiParameters([{ type: 'uint256' }], [HAT_ID]),
      encodeAbiParameters([{ type: 'bool' }], [true]),
      encodeAbiParameters([{ type: 'address' }], [OWNER]),
    ]
    respond = (i) => ({ result: replies[i] })

    const results = await readContracts(
      [read('hatOf', [1]), read('isManager', [1, OWNER]), read('ownerOf', [1])],
      { chainId: 42161 }
    )

    expect(results).to.deep.equal([
      { result: HAT_ID.toString() },
      { result: true },
      { result: OWNER },
    ])
  })

  it('never sends a secret key', async () => {
    respond = () => ({ result: encodeAbiParameters([{ type: 'uint256' }], [BigInt(1)]) })
    await readContracts([read('hatOf', [2])], { chainId: 42161 })
    expect(requestHeaders.length).to.be.greaterThan(0)
    requestHeaders.forEach((headers) => expect(headers.get('x-secret-key')).to.equal(null))
  })

  it('leaves one reverted read undefined without losing the others', async () => {
    respond = (i) =>
      i === 0
        ? { error: { code: 3, message: 'execution reverted' } }
        : { result: encodeAbiParameters([{ type: 'uint256' }], [BigInt(5)]) }
    const results = await readContracts([read('hatOf', [3]), read('hatOf', [4])], {
      chainId: 42161,
    })
    expect(results).to.deep.equal([{ result: undefined }, { result: '5' }])
  })

  it('rejects when every read fails, so callers do not treat an outage as data', async () => {
    respond = () => ({ error: { code: -32000, message: 'rpc down' } })
    let error: unknown
    await readContracts([read('hatOf', [5]), read('hatOf', [6])], { chainId: 42161 }).catch(
      (e) => (error = e)
    )
    expect(error).to.not.equal(undefined)
  })
})
