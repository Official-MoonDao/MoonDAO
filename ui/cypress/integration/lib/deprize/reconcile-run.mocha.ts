import { DEFAULT_CHAIN_V5 } from 'const/config'
import { encodeAbiParameters, encodeEventTopics, pad, parseAbiItem, toHex } from 'viem'
import { complianceAlertText } from '@/lib/deprize/complianceAlerts'
import { createPacedExplorerGet } from '@/lib/deprize/etherscanLogs'
import { BET_EVENT_SIGNATURE } from '@/lib/deprize/eventSignatures'
import { reconcileCursorKey } from '@/lib/deprize/reconcile'
import { runDePrizeReconcile } from '@/lib/deprize/runReconcile'

const WEBHOOK = 'https://discord.test/api/webhooks/1/x'
const REDIS = 'https://redis.test'
const START = 100
const LATEST = 5000
const BET_AT = 1_790_000_000
const PERMITTED = '0x1234567890123456789012345678901234567890'
const UNKNOWN = '0x1111111111111111111111111111111111111111'
const LIMITED = {
  status: '0',
  message: 'NOTOK',
  result: 'Max calls per sec rate limit reached (3/sec)',
}

const betEvent = parseAbiItem(BET_EVENT_SIGNATURE)
const betLog = (bettor: `0x${string}`, hash: string) => ({
  address: '0x0',
  topics: encodeEventTopics({ abi: [betEvent], args: { deprizeId: 1n, bettor } }),
  data: encodeAbiParameters(
    [{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }],
    [0n, 1n, 1n, 1n]
  ),
  blockNumber: toHex(200),
  timeStamp: toHex(BET_AT),
  logIndex: '0x0',
  transactionHash: hash,
})

/** A clock that only moves when the job waits, or a little for each call. */
function fakeClock() {
  let time = 0
  return {
    now: () => time,
    tick: (ms: number) => void (time += ms),
    sleep: async (ms: number) => void (time += ms),
  }
}

describe('DePrize reconciliation run', () => {
  const realFetch = globalThis.fetch
  const ENV = {
    UPSTASH_REDIS_URL: REDIS,
    UPSTASH_REDIS_TOKEN: 'token',
    ETHERSCAN_API_KEY: 'key',
    DEPRIZE_RECONCILE_START_BLOCK: String(START),
    DEPRIZE_COMPLIANCE_WEBHOOK_URL: WEBHOOK,
  }
  const realEnv = Object.keys(ENV).map((name) => [name, process.env[name]] as const)
  let clock: ReturnType<typeof fakeClock>
  let explorerCalls: number[]
  let refused: number
  let othersOnTheKey: number[]
  let alerts: any[]
  let store: Map<string, unknown>

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })

  /** Etherscan's free plan: 3 calls in any second, counting other callers on the key. */
  function explorer(url: URL) {
    clock.tick(20)
    const now = clock.now()
    const recent = [...explorerCalls, ...othersOnTheKey].filter((t) => t <= now && t > now - 1000)
    if (recent.length >= 3) {
      refused += 1
      return json(LIMITED)
    }
    explorerCalls.push(now)
    if (url.searchParams.get('action') === 'eth_blockNumber') {
      return json({ jsonrpc: '2.0', id: 1, result: toHex(LATEST) })
    }
    const isBet = url.searchParams.get('topic0') === encodeEventTopics({ abi: [betEvent] })[0]
    return isBet
      ? json({
          status: '1',
          message: 'OK',
          result: [betLog(PERMITTED, '0xaa'), betLog(UNKNOWN, '0xbb')],
        })
      : json({ status: '0', message: 'No records found', result: [] })
  }

  /** Upstash sends text back as base64, except for a plain "OK". */
  function redis([name, key, value]: any[]) {
    const command = String(name).toLowerCase()
    if (command === 'set') {
      store.set(key, value)
      return { result: 'OK' }
    }
    const found = store.get(key) ?? (command === 'lrange' ? [] : null)
    return { result: Array.isArray(found) ? found.map(btoa) : found && btoa(String(found)) }
  }

  /** `count` of the registry and `marketOf` of the mint: three prizes, three markets. */
  function chain(call: any) {
    const data = String(call.params?.[0]?.data ?? '')
    const result = data.length <= 10 ? 3n : 0xaan + BigInt(`0x${data.slice(10)}`)
    return { jsonrpc: '2.0', id: call.id, result: pad(toHex(result)) }
  }

  beforeEach(() => {
    clock = fakeClock()
    explorerCalls = []
    refused = 0
    othersOnTheKey = []
    alerts = []
    store = new Map<string, unknown>([
      [`deprize:permit:by-wallet:${PERMITTED}`, ['r1']],
      [
        'deprize:permit:record:r1',
        JSON.stringify({
          wallet: PERMITTED,
          deprizeId: 1,
          chainId: DEFAULT_CHAIN_V5.id,
          issuedAt: new Date((BET_AT - 30) * 1000).toISOString(),
          deadline: String(BET_AT + 600),
        }),
      ],
    ])
    Object.assign(process.env, ENV)
    globalThis.fetch = (async (input: any, init?: any) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (url.host === 'api.etherscan.io') return explorer(url)
      const body = await request.json()
      if (url.origin === REDIS) {
        // The client groups commands into one pipeline request.
        return json(Array.isArray(body[0]) ? body.map(redis) : redis(body))
      }
      if (request.url === WEBHOOK) {
        // Discord's own rule: 400 for a message with nothing to show.
        if (!body.content)
          return json({ code: 50006, message: 'Cannot send an empty message' }, 400)
        alerts.push(body)
        return new Response(null, { status: 204 })
      }
      return json(Array.isArray(body) ? body.map(chain) : chain(body))
    }) as typeof fetch
  })

  afterEach(() => {
    globalThis.fetch = realFetch
    for (const [name, value] of realEnv) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  const run = () =>
    runDePrizeReconcile(createPacedExplorerGet({ sleep: clock.sleep, now: clock.now }))

  it('finishes, reports the bet with no permit, and saves its place', async () => {
    const result = await run()
    expect(result).to.include({ ok: true, bets: 2, unmatchedBets: 1, lastProcessedBlock: LATEST })
    expect(explorerCalls.length).to.be.greaterThan(4)
    expect(refused).to.equal(0)
    expect(alerts).to.have.length(1)
    expect(alerts[0]).to.include({ kind: 'unmatched-bet', txHash: '0xbb' })
    expect(alerts[0].content).to.include('Bet with no matching permit').and.include('0xbb')
    expect(store.get(reconcileCursorKey(DEFAULT_CHAIN_V5.id))).to.equal(LATEST)
  })

  it('waits and retries when the rest of the site has used up the key', async () => {
    othersOnTheKey = Array.from({ length: 12 }, (_, i) => 700 + i * 250)
    const result = await run()
    expect(refused).to.be.greaterThan(0)
    expect(result).to.include({ ok: true, unmatchedBets: 1 })
  })

  it('gives up in time to report the failure when it is always refused', async () => {
    othersOnTheKey = Array.from({ length: 1000 }, (_, i) => i * 100)
    const result = await run()
    expect(result).to.include({ ok: false, error: LIMITED.result, lastProcessedBlock: null })
    expect(clock.now()).to.be.lessThan(40_000)
    expect(alerts.map((a) => a.kind)).to.deep.equal(['reconcile-failed'])
    expect(store.has(reconcileCursorKey(DEFAULT_CHAIN_V5.id))).to.equal(false)
  })

  it('keeps its place and says why when an alert is not delivered', async () => {
    process.env.DEPRIZE_COMPLIANCE_WEBHOOK_URL = 'https://nowhere.invalid/'
    const next = globalThis.fetch
    globalThis.fetch = (async (input: any, init?: any) =>
      String(input?.url ?? input).startsWith('https://nowhere.invalid')
        ? json({}, 404)
        : next(input, init)) as typeof fetch
    const result = await run()
    expect(result.ok).to.equal(false)
    expect(result.error).to.equal(
      '1 alerts not delivered, 0 permit lookups failed; cursor unchanged'
    )
    expect(store.has(reconcileCursorKey(DEFAULT_CHAIN_V5.id))).to.equal(false)
  })
})

describe('createPacedExplorerGet', () => {
  it('does not wait out the daily limit', async () => {
    let calls = 0
    const daily = {
      status: '0',
      result: 'Max daily rate limit reached. 100000 (100%) of 100000 day/limit',
    }
    const clock = fakeClock()
    const get = createPacedExplorerGet({
      get: async () => ((calls += 1), daily),
      sleep: clock.sleep,
      now: clock.now,
    })
    expect(await get(new URLSearchParams())).to.equal(daily)
    expect(calls).to.equal(1)
  })
})

describe('complianceAlertText', () => {
  it('leaves out empty fields and fits in one Discord message', () => {
    const alert = { kind: 'wallet-denied', timestamp: 'now', country: null } as const
    expect(complianceAlertText(alert)).to.equal('Wallet denied for new bets\ntimestamp: now')
    expect(complianceAlertText({ ...alert, reason: 'x'.repeat(5000) }).length).to.equal(2000)
  })
})
