import { expect } from 'chai'
import { getProposalCycle } from '../lib/projectCycle/cycleQuarters'
import { MEMBER_VOTE_VMOONEY_SNAPSHOTS } from '../lib/proposals/vMooneySnapshots'
import { DEFAULT_CHAIN_V5 } from '../const/config'

/** The tally saves what it counted and the audit replays it. Chain, tables and Redis are replaced. */

const VOTERS = ['0x' + 'a1'.repeat(20), '0x' + 'b2'.repeat(20), '0x' + 'c3'.repeat(20)]
const { quarter, year } = getProposalCycle()

describe('Member Vote tally snapshot', () => {
  const restore: (() => void)[] = []
  const realFetch = global.fetch
  const { log, warn, error } = console
  const { UPSTASH_REDIS_URL, UPSTASH_REDIS_TOKEN } = process.env
  let loadedBefore: Set<string>
  const stored: Record<string, string> = {}
  let redisDown = false
  let balances: number[] = []
  let ballots: Record<string, number>[] = []
  let teams: Record<string, string[]> = {}
  let writes: any[] = []
  let tallyHandler: any
  let compute: typeof import('../lib/proposals/computeMemberVoteOutcome').computeMemberVoteOutcome

  const replace = (path: string, exports?: Record<string, unknown>) => {
    const id = require.resolve(path)
    const previous = require.cache[id]
    if (exports) {
      require.cache[id] = { id, filename: id, loaded: true, exports } as any
    } else delete require.cache[id]
    restore.push(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
  }

  before(function () {
    this.timeout(60_000)
    loadedBefore = new Set(Object.keys(require.cache))
    const need = () => {
      if (redisDown) throw new Error('Redis is down')
    }
    const stub = (path: string, values: Record<string, unknown>) =>
      replace(path, { __esModule: true, ...values })
    stub('@upstash/redis', {
      Redis: class {
        get = async (key: string) => (need(), stored[key] ? JSON.parse(stored[key]) : null)
        set = async (key: string, value: unknown, opts?: { nx?: boolean }) => {
          need()
          if (opts?.nx && stored[key]) return null
          stored[key] = JSON.stringify(value)
          return 'OK'
        }
      },
    })
    stub('thirdweb', {
      getContract: () => ({}),
      readContract: async () => true,
      prepareContractCall: (call: any) => call,
      sendAndConfirmTransaction: async ({ transaction }: any) => {
        writes.push(transaction.params)
        return { transactionHash: '0xtx' }
      },
    })
    stub('thirdweb/chains', { getRpcUrlForChain: () => 'http://rpc.invalid' })
    stub('@safe-global/protocol-kit', {
      default: { init: async () => ({ getOwners: async () => [], getThreshold: async () => 1 }) },
    })
    stub('../lib/google/hsm-signer', { createHSMWallet: async () => ({}) })
    stub('../lib/thirdweb/serverClient', { serverClient: {} })
    stub('../lib/utils/dates', {
      ...require('../lib/utils/dates'),
      getThirdThursdayOfQuarterTimestamp: () => new Date('2026-01-15T00:00:00Z'),
    })
    stub('../lib/project/projectTeamWallets', {
      fetchProjectTeamWallets: async () => ({ wallets: teams, failedProjectIds: [] }),
    })
    stub('../lib/tokens/hooks/useTotalVMOONEY', { fetchTotalVMOONEYs: async () => balances })
    stub('../lib/tableland/queryTable', {
      default: async (_chain: unknown, sql: string) => {
        if (/proposals/i.test(sql)) {
          return ballots.map((b, i) => ({ address: VOTERS[i], distribution: JSON.stringify(b) }))
        }
        if (/citizen/i.test(sql)) return []
        return [1, 2, 3, 4].map((id) => ({
          id,
          MDP: 9000 + id,
          name: `P${id}`,
          proposalIPFS: `p${id}`,
        }))
      },
    })
    const pass = async (_req: unknown, _res: unknown, next: () => void) => next()
    stub('../middleware/rateLimit', { rateLimit: pass })
    stub('../middleware/isOperator', { isOperator: pass })
    global.fetch = (async () => ({
      ok: true,
      json: async () => ({ authorAddress: '0x' + 'dd'.repeat(20), totalBudgetUSDC: 100 }),
    })) as any
    replace('../lib/proposals/memberVoteSnapshotStore')
    replace('../lib/proposals/computeMemberVoteOutcome')
    replace('../pages/api/proposals/vote')
    tallyHandler = require('../pages/api/proposals/vote').default
    compute = require('../lib/proposals/computeMemberVoteOutcome').computeMemberVoteOutcome
  })
  after(() => {
    restore.reverse().forEach((undo) => undo())
    // Modules first loaded here hold the replacements; later specs need the real ones.
    for (const id of Object.keys(require.cache)) {
      if (!loadedBefore.has(id) && !id.includes('node_modules')) delete require.cache[id]
    }
    global.fetch = realFetch
    for (const [name, value] of Object.entries({ UPSTASH_REDIS_URL, UPSTASH_REDIS_TOKEN })) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })
  afterEach(() => void Object.assign(console, { log, warn, error }))
  beforeEach(() => {
    process.env.UPSTASH_REDIS_URL = 'https://redis.invalid'
    process.env.UPSTASH_REDIS_TOKEN = 'test'
    // The tally logs whole tables.
    console.log = console.warn = console.error = () => {}
    redisDown = false
    for (const key of Object.keys(stored)) delete stored[key]
    writes = []
    balances = [900, 400, 100]
    ballots = [{ '1': 60, '2': 40 }, { '2': 50, '3': 50 }, { '4': 100 }]
    teams = { '4': [VOTERS[2], VOTERS[1]] }
  })

  const tally = async () => {
    const res: any = {
      status: (code: number) => ((res.code = code), res),
      json: (body: any) => ((res.body = body), res),
    }
    await tallyHandler({ method: 'POST', body: { quarter, year } }, res)
    return res
  }
  const audit = async () => {
    const outcome = await compute({ chain: DEFAULT_CHAIN_V5, quarter, year, includeAudit: true })
    return Object.fromEntries(outcome!.results.map((r) => [r.projectId, r.percentage]))
  }

  it('keeps the audit on the tallied result after locks, ballots and teams change', async () => {
    const res = await tally()
    expect(res.code).to.equal(200)
    expect(res.body.snapshot).to.deep.equal({ saved: true })

    balances = [1, 1, 90_000]
    ballots = [{ '3': 100 }, { '3': 100 }, { '3': 100 }]
    teams = {}
    expect(await audit()).to.deep.equal(res.body.outcome)
  })

  it('accepts a repeat of the same tally, whatever order the team comes back in', async () => {
    await tally()
    teams = { '4': [VOTERS[1], VOTERS[2]] }
    expect((await tally()).body.snapshot).to.deep.equal({ saved: true })
  })

  it('keeps the first snapshot and says so when a later tally differs', async () => {
    const first = await tally()
    const before = { ...stored }
    balances = [1, 1, 90_000]
    const second = await tally()
    expect(second.code).to.equal(200)
    expect(second.body.outcome).to.not.deep.equal(first.body.outcome)
    expect(second.body.snapshot.saved).to.equal(false)
    expect(second.body.snapshot.warning).to.include('different numbers')
    expect(stored).to.deep.equal(before)
  })

  it('finishes the same tally, with a warning, when the save fails', async () => {
    const good = await tally()
    const goodWrites = writes
    for (const breakIt of [
      () => (redisDown = true),
      () => void (process.env.UPSTASH_REDIS_TOKEN = ''),
    ]) {
      writes = []
      breakIt()
      const res = await tally()
      expect(res.code).to.equal(200)
      expect(res.body.snapshot.saved).to.equal(false)
      expect(res.body.snapshot.warning).to.include('was not saved')
      expect(res.body.outcome).to.deep.equal(good.body.outcome)
      expect(writes).to.deep.equal(goodWrites)
      // The audit still answers, from live data.
      expect(await audit()).to.deep.equal(good.body.outcome)
    }
  })

  it('prefers a committed snapshot over the saved one', async () => {
    await tally()
    const key = `${year}-Q${quarter}`
    const previous = MEMBER_VOTE_VMOONEY_SNAPSHOTS[key]
    MEMBER_VOTE_VMOONEY_SNAPSHOTS[key] = {
      quarter,
      year,
      voteCloseTimestamp: 1,
      snapshotTakenAt: 1,
      vMOONEY: { [VOTERS[0]]: 100 },
      distributions: { [VOTERS[0]]: { '3': 100 } },
      teamWallets: {},
    }
    try {
      expect((await audit())['3']).to.equal(100)
    } finally {
      if (previous) MEMBER_VOTE_VMOONEY_SNAPSHOTS[key] = previous
      else delete MEMBER_VOTE_VMOONEY_SNAPSHOTS[key]
    }
  })
})
