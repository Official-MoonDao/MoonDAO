import { expect } from 'chai'
import { ethers } from 'ethers'
import type { ContributionEntry } from '../lib/contributions/archive'
import {
  DAY_SECONDS,
  buildRenewalPipeline,
  daysUntil,
  expiryClusters,
  expiryPhrase,
  outreachDraft,
  parseMembershipKind,
  parseTokenId,
  renewalStage,
  teamRenewalDigest,
  trimEth,
  type MembershipTerm,
} from '../lib/subscription/renewalPipeline'

const NOW = Date.UTC(2026, 11, 28) / 1000
const at = (days: number) => NOW + days * DAY_SECONDS

function team(tokenId: string, days: number | null, extra: Partial<MembershipTerm> = {}) {
  return {
    kind: 'team' as const,
    tokenId,
    name: `Team ${tokenId}`,
    expiresAt: days == null ? null : at(days),
    yearEth: 0.36,
    ...extra,
  }
}

describe('renewal pipeline', () => {
  it('puts every boundary in exactly one stage', () => {
    expect(renewalStage(at(90) + 1, NOW)).to.equal('active')
    expect(renewalStage(at(90), NOW)).to.equal('upcoming')
    expect(renewalStage(at(30) + 1, NOW)).to.equal('upcoming')
    expect(renewalStage(at(30), NOW)).to.equal('due')
    expect(renewalStage(NOW + 1, NOW)).to.equal('due')
    expect(renewalStage(NOW, NOW)).to.equal('grace')
    expect(renewalStage(at(-30), NOW)).to.equal('grace')
    expect(renewalStage(at(-30) - 1, NOW)).to.equal('lapsed')
  })

  it('never calls a live membership expired, or an expired one live', () => {
    expect(daysUntil(NOW + 60, NOW)).to.equal(1)
    expect(daysUntil(NOW - 60, NOW)).to.equal(-1)
    expect(expiryPhrase(daysUntil(NOW + 60, NOW))).to.equal('expires within a day')
    expect(expiryPhrase(daysUntil(NOW - 60, NOW))).to.equal('expired in the last day')
    expect(expiryPhrase(daysUntil(at(-3), NOW))).to.equal('expired 3 days ago')
  })

  it('counts unread and unpriced memberships instead of hiding them', () => {
    const pipeline = buildRenewalPipeline(
      [
        team('1', null),
        team('2', 10, { yearEth: null }),
        team('3', 10),
        team('4', 0 - NOW / DAY_SECONDS),
      ],
      NOW
    )
    expect(pipeline.unreadCount).to.equal(1)
    expect(pipeline.noTermCount).to.equal(1)
    expect(pipeline.unpricedCount).to.equal(1)
    const due = pipeline.totals.find((total) => total.stage === 'due')
    expect(due).to.deep.include({ count: 2, payingCount: 1, eth: 0.36 })
  })

  it('leaves free members out of the paying count', () => {
    const { totals } = buildRenewalPipeline([team('1', 5, { yearEth: 0 }), team('2', 5)], NOW)
    expect(totals.find((total) => total.stage === 'due')).to.deep.include({
      count: 2,
      payingCount: 1,
    })
  })

  it('lists the most urgent first and the freshest lapse first', () => {
    const { rows } = buildRenewalPipeline(
      [team('1', 200), team('2', -5), team('3', 20), team('4', 3), team('5', -2), team('6', -90)],
      NOW
    )
    expect(rows.map((row) => row.tokenId)).to.deep.equal(['4', '3', '5', '2', '6', '1'])
  })

  it('spots many renewals falling on one day', () => {
    const { rows } = buildRenewalPipeline(
      [team('1', 47), team('2', 47), team('3', 47), team('4', 50)],
      NOW
    )
    expect(expiryClusters(rows)).to.have.length(1)
    expect(expiryClusters(rows)[0]).to.include({ date: '2027-02-13', count: 3 })
  })

  it('accepts Team 0 and rejects anything that is not a plain id', () => {
    expect(parseTokenId('0')).to.equal('0')
    expect(parseTokenId('25')).to.equal('25')
    for (const bad of [
      '',
      '01',
      '-1',
      '1.5',
      '1e3',
      '1;DROP',
      '1 OR 1=1',
      undefined,
      ['1'],
      '9999999999',
    ]) {
      expect(parseTokenId(bad), String(bad)).to.equal(null)
    }
    expect(parseMembershipKind('team')).to.equal('team')
    expect(parseMembershipKind('project')).to.equal(null)
  })

  it('writes a draft that matches the member’s state', () => {
    const base = { kind: 'team' as const, name: 'LunCo', expiresAt: at(47) }
    const live = outreachDraft({ ...base, daysLeft: 47 }, 'https://x.test/renew/team/12')
    expect(live).to.contain('runs through February 13, 2027')
    expect(live).to.contain('https://x.test/renew/team/12')
    const over = outreachDraft({ ...base, expiresAt: at(-4), daysLeft: -4 }, 'u')
    expect(over).to.contain('expired on')
    const trial = outreachDraft(
      { kind: 'citizen', name: '', expiresAt: at(3), daysLeft: 3, freeMonth: true },
      'u'
    )
    expect(trial).to.match(/^Hi,/)
    expect(trial).to.contain('free month')
    expect(trial).not.to.contain('Citizenship runs through')
  })
})

describe('Team renewal digest', () => {
  it('is silent when nothing is due', () => {
    expect(
      teamRenewalDigest(buildRenewalPipeline([team('1', 200)], NOW), 'https://m.test', 1500)
    ).to.equal(null)
  })

  it('still speaks up when expiries could not be read', () => {
    const note = teamRenewalDigest(
      buildRenewalPipeline([team('1', null)], NOW),
      'https://m.test',
      null
    )
    expect(note).to.contain('1 could not be read')
  })

  it('totals only what is due and links to the admin page', () => {
    const note = teamRenewalDigest(
      buildRenewalPipeline([team('1', 47), team('2', -3), team('3', 75), team('4', -80)], NOW),
      'https://m.test',
      1500
    )!
    expect(note).to.contain('2 due within 60 days')
    expect(note).to.contain('0.72 ETH (about $1,080)')
    expect(note).to.contain('https://m.test/admin/renewals')
    expect(note).not.to.contain('Team 3')
    expect(note).not.to.contain('Team 4')
  })

  it('strips Discord formatting and stays inside the message limit', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      team(String(i + 1), 10, { name: `@everyone **[x](http://evil.test)** ${'n'.repeat(90)}` })
    )
    const note = teamRenewalDigest(buildRenewalPipeline(many, NOW), 'https://m.test', 1500)!
    expect(note.length).to.be.lessThan(2000)
    expect(note).not.to.contain('@everyone')
    expect(note).not.to.contain('](http')
    expect(note).to.match(/…and \d+ more/)
  })
})

describe('Team names in the digest', () => {
  const digest = (extra: Partial<MembershipTerm>) =>
    teamRenewalDigest(buildRenewalPipeline([team('7', 10, extra)], NOW), 'https://m.test', null)!

  it('cannot add links or fake lines', () => {
    const note = digest({ name: 'https://evil.test\n• Fake Team: paid' })
    expect(note).not.to.contain('https://evil')
    expect(note.split('\n')).to.have.length(3)
  })

  it('never posts a private name', () => {
    const note = digest({ name: 'Hidden Co', isPrivate: true })
    expect(note).not.to.contain('Hidden')
    expect(note).to.contain('Team 7')
  })

  it('stays silent for a canceled membership', () => {
    const canceled = buildRenewalPipeline([{ ...team('7', 10), expiresAt: 0 }], NOW)
    expect(teamRenewalDigest(canceled, 'https://m.test', null)).to.equal(null)
  })
})

describe('Team renewal digest route', () => {
  const CHANNEL = '123456789012345678'
  const realFetch = global.fetch
  const restore: (() => void)[] = []
  let handler: (req: any, res: any) => Promise<any>
  let terms: MembershipTerm[]
  let discordStatus: number
  let posts: string[]

  before(function () {
    this.timeout(30_000) // compiles the route
    const stub = (path: string, values?: Record<string, unknown>) => {
      const id = require.resolve(path)
      const previous = require.cache[id]
      if (values) require.cache[id] = { id, filename: id, loaded: true, exports: values } as any
      else delete require.cache[id]
      restore.push(() => {
        if (previous) require.cache[id] = previous
        else delete require.cache[id]
      })
    }
    for (const key of ['CRON_SECRET', 'DISCORD_BOT_TOKEN', 'TEAM_RENEWAL_CHANNEL_ID']) {
      const saved = process.env[key]
      restore.push(() => {
        if (saved === undefined) delete process.env[key]
        else process.env[key] = saved
      })
    }
    stub('../lib/etherscan', { getETHPrice: async () => 1500 })
    stub('../lib/subscription/renewalPipelineRead', {
      loadMembershipTerms: async () => ({ terms }),
    })
    stub('../pages/api/cron/team-renewal-digest')
    handler = require('../pages/api/cron/team-renewal-digest').default
  })
  after(() => {
    global.fetch = realFetch
    restore.forEach((undo) => undo())
  })
  beforeEach(() => {
    process.env.CRON_SECRET = 'secret'
    process.env.DISCORD_BOT_TOKEN = 'token'
    delete process.env.TEAM_RENEWAL_CHANNEL_ID
    terms = [{ ...team('1', null), expiresAt: Math.floor(Date.now() / 1000) + 10 * DAY_SECONDS }]
    discordStatus = 200
    posts = []
    global.fetch = (async (url: string) => {
      posts.push(url)
      return new Response('{"id":"1"}', { status: discordStatus })
    }) as any
  })

  async function call(query: Record<string, string>) {
    const res: any = {
      setHeader() {},
      status(code: number) {
        res.statusCode = code
        return res
      },
      json(body: unknown) {
        res.body = body
        return res
      },
    }
    await handler({ method: 'POST', headers: { authorization: 'Bearer secret' }, query }, res)
    return { status: res.statusCode, body: res.body }
  }

  it('fails a live run when the channel is not set', async () => {
    const { status, body } = await call({ live: '1' })
    expect(status).to.equal(503)
    expect(body).to.include({ ok: false, message: 'TEAM_RENEWAL_CHANNEL_ID is not set', teams: 1 })
    process.env.TEAM_RENEWAL_CHANNEL_ID = '#renewals'
    expect((await call({ live: '1' })).body.message).to.equal(
      'TEAM_RENEWAL_CHANNEL_ID is not a Discord channel ID'
    )
    expect(posts).to.have.length(0)
  })

  it('still reports counts on a dry run without a channel', async () => {
    const { status, body } = await call({})
    expect(status).to.equal(200)
    expect(body).to.include({ ok: true, posted: false, configured: false, live: false, teams: 1 })
  })

  it('stays green when nothing is due', async () => {
    terms = []
    const { status, body } = await call({ live: '1' })
    expect(status).to.equal(200)
    expect(body).to.include({ ok: true, posted: false, nothingDue: true })
  })

  it('posts when the channel is set, and says why when Discord refuses', async () => {
    process.env.TEAM_RENEWAL_CHANNEL_ID = CHANNEL
    expect((await call({ live: '1' })).body).to.include({ ok: true, posted: true })
    expect(posts).to.deep.equal([`https://discord.com/api/v10/channels/${CHANNEL}/messages`])
    const realError = console.error
    console.error = () => {}
    try {
      discordStatus = 403
      const { status, body } = await call({ live: '1' })
      expect(status).to.equal(502)
      expect(body.message).to.equal('Discord post failed: discord-rejected')
    } finally {
      console.error = realError
    }
  })
})

describe('trimEth', () => {
  it('formats amounts for people', () => {
    expect(trimEth(0.36)).to.equal('0.36')
    expect(trimEth(4.68)).to.equal('4.68')
    expect(trimEth(10)).to.equal('10')
    expect(trimEth(0)).to.equal('0')
    expect(trimEth(Number.NaN)).to.equal('0')
  })
})

describe('Citizen renewal reads', () => {
  const OWNER = '0x' + 'ab'.repeat(20)
  const ORDINARY = { id: 5, name: 'Ryan', image: 'ipfs://ryan', view: 'public', formId: 'f5' }
  // What a signup from Europe leaves onchain, whether or not the person is hidden.
  const PLACEHOLDER = {
    id: 300,
    name: 'MoonDAO Citizen',
    image: 'ipfs://badge',
    view: 'public',
    formId: '',
  }
  const provider = ethers.providers.JsonRpcProvider.prototype as any
  const realSend = provider.send
  const restore: (() => void)[] = []

  let read: typeof import('../lib/subscription/renewalPipelineRead')
  let store: typeof import('../lib/citizen/privateProfile/store')
  let citizens: Record<string, unknown>[]
  let onchain: { createdAt: number; origin?: number }[]
  let archive: () => Promise<ContributionEntry[]>
  let archiveConfigured: boolean
  let expiresAt: number

  const archived = (days: number, wallet = OWNER.toLowerCase()) =>
    ({ key: `archive:${days}`, wallet, createdAt: at(days) } as ContributionEntry)
  const facts = async (id: number) => (await read.loadRenewalPage('citizen', `${id}`, NOW))!.facts

  before(function () {
    this.timeout(30_000) // compiles the readers
    // CI holds the real credentials, and the free-month read would use them.
    for (const key of ['UPSTASH_REDIS_URL', 'UPSTASH_REDIS_TOKEN']) {
      const saved = process.env[key]
      delete process.env[key]
      restore.push(() => {
        if (saved !== undefined) process.env[key] = saved
      })
    }
    const stub = (path: string, values: Record<string, unknown>) => {
      const id = require.resolve(path)
      const previous = require.cache[id]
      require.cache[id] = { id, filename: id, loaded: true, exports: values } as any
      restore.push(() => {
        if (previous) require.cache[id] = previous
        else delete require.cache[id]
      })
    }
    const { labelPlaceholderRows } = require('../lib/citizen/privateProfile/shared')
    const archiveModule = { ...require('../lib/contributions/archive') }
    stub('../lib/thirdweb/serverClient', { serverClient: {} })
    stub('../lib/tableland/queryTable', {
      __esModule: true,
      default: async (_chain: unknown, statement: string) => {
        if (/FROM CONTRIBUTIONS/i.test(statement)) {
          return onchain.map((row, i) => ({ id: i, author: OWNER, origin: 0, links: '', ...row }))
        }
        const id = /WHERE id = (\d+)/.exec(statement)?.[1]
        // Only the columns asked for come back, as from the real table.
        const columns = /^SELECT (.+?) FROM/.exec(statement)![1].split(', ')
        return labelPlaceholderRows(
          citizens
            .filter((row) => !id || String(row.id) === id)
            .map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])))
        )
      },
    })
    stub('../lib/contributions/archive', {
      ...archiveModule,
      isArchiveConfigured: () => archiveConfigured,
      getArchiveEntries: () => archive(),
    })
    for (const path of [
      '../lib/contributions/getOnchainContributions',
      '../lib/contributions/getContributions',
      '../lib/subscription/renewalPipelineRead',
    ]) {
      const id = require.resolve(path)
      delete require.cache[id]
      restore.push(() => delete require.cache[id])
    }
    store = require('../lib/citizen/privateProfile/store')
    read = require('../lib/subscription/renewalPipelineRead')

    const multicall = new ethers.utils.Interface([
      'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) view returns ((bool success, bytes returnData)[] returnData)',
    ])
    const membership = new ethers.utils.Interface([
      'function expiresAt(uint256) view returns (uint256)',
      'function ownerOf(uint256) view returns (address)',
      'function getRenewalPrice(address, uint64) view returns (uint256)',
    ])
    provider.send = async function (this: any, method: string, params: any[]) {
      if (method === 'eth_chainId') return ethers.utils.hexValue(this.network.chainId)
      if (method !== 'eth_call') throw new Error(`Unexpected ${method}`)
      const { calls } = multicall.decodeFunctionData('aggregate3', params[0].data)
      const answers: Record<string, unknown> = { expiresAt, ownerOf: OWNER, getRenewalPrice: 1 }
      const results = calls.map(({ callData }: any) => {
        const { name } = membership.getFunction(callData.slice(0, 10))
        return [true, membership.encodeFunctionResult(name as any, [answers[name]])]
      })
      return multicall.encodeFunctionResult('aggregate3', [results])
    }
  })
  after(() => {
    provider.send = realSend
    restore.forEach((undo) => undo())
    store.setProfileDbForTests(null)
  })
  beforeEach(() => {
    store.setProfileDbForTests(store.createMemoryDb())
    citizens = [ORDINARY, PLACEHOLDER]
    onchain = [{ createdAt: at(-10) }]
    archive = async () => [
      archived(-100),
      archived(-200),
      archived(-500),
      archived(-100, '0xother'),
    ]
    archiveConfigured = true
    expiresAt = at(20)
  })

  const saveProfile = (isPublic: boolean) =>
    store.saveProfile(300, {
      status: 'active',
      name: 'Amélie Dupont',
      photoId: null,
      isPublic,
    } as any)

  it('counts archived and onchain work from the past year', async () => {
    onchain.push({ createdAt: at(-400) }, { createdAt: at(-90), origin: 1 })
    expect(await facts(5)).to.deep.equal([
      { figure: 3, label: 'contributions shared this past year' },
    ])
  })

  it('leaves the count out when the archive cannot be read', async () => {
    const realError = console.error
    console.error = () => {}
    try {
      archive = async () => {
        throw new Error('down')
      }
      expect(await facts(5)).to.deep.equal([])
    } finally {
      console.error = realError
    }
    archive = async () => []
    archiveConfigured = false
    expect(await facts(5)).to.deep.equal([])
  })

  it('shows nothing about a hidden off-chain profile', async () => {
    const hidden = { name: null, image: null, facts: [] }
    expect(await read.loadRenewalPage('citizen', '300', NOW)).to.deep.include(hidden)
    await saveProfile(false)
    expect(await read.loadRenewalPage('citizen', '300', NOW)).to.deep.include(hidden)
  })

  it('shows an off-chain profile its owner made public', async () => {
    await saveProfile(true)
    const page = await read.loadRenewalPage('citizen', '300', NOW)
    expect(page).to.include({ name: 'Amélie Dupont', image: 'ipfs://badge' })
    expect(page!.facts).to.have.length(1)
  })

  it('tells operators a hidden profile is private, and greets nobody by its label', async () => {
    const terms = async () => (await read.loadMembershipTerms('citizen')).terms
    const [ordinary, hidden] = await terms()
    expect(ordinary).to.include({ name: 'Ryan', isPrivate: false })
    expect(hidden).to.include({ tokenId: '300', name: '', isPrivate: true })
    const { rows } = buildRenewalPipeline([hidden], NOW)
    expect(outreachDraft(rows[0], 'u')).to.match(/^Hi,/)

    await saveProfile(true)
    expect((await terms())[1]).to.include({ name: 'Amélie Dupont', isPrivate: false })
  })

  it('keeps a regular Citizen who shares the placeholder name public', async () => {
    citizens = [{ ...PLACEHOLDER, formId: 'f300' }]
    const page = await read.loadRenewalPage('citizen', '300', NOW)
    expect(page).to.include({ name: 'MoonDAO Citizen' })
    const { terms } = await read.loadMembershipTerms('citizen')
    expect(terms[0]).to.include({ name: 'MoonDAO Citizen', isPrivate: false })
  })
})
