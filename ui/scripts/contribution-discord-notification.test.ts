/// <reference types="node" />
import { expect } from 'chai'
import type { Contribution } from '../lib/contributions/getSheetContributions'
import { buildContent, suppressLinkPreviews } from '../lib/contributions/notifyNewContributions'

const ROW = {
  id: 7,
  author: '0x1234567890abcdef1234567890abcdef12345678',
  title: 'Lunar demo',
  description: 'A write-up',
  area: 'community',
  links: '',
  cycleId: 1,
  createdAt: 0,
  origin: 0,
  hidden: 0,
}

describe('contribution notify route', () => {
  const originalFetch = global.fetch
  const replaced: [string, NodeModule | undefined][] = []
  const savedEnv: Record<string, string | undefined> = {}
  let handler: (req: any, res: any) => Promise<void>
  let row: any
  let discordOk: boolean
  let posted: { url: string; body: any }[]
  const keys = new Map<string, string>()

  function replaceModule(id: string, exports: Record<string, unknown>) {
    const file = require.resolve(id)
    replaced.push([file, require.cache[file]])
    require.cache[file] = { id: file, filename: file, exports, loaded: true } as any
  }
  function reload(id: string) {
    const file = require.resolve(id)
    replaced.push([file, require.cache[file]])
    delete require.cache[file]
    return require(file)
  }

  before(function () {
    this.timeout(30_000) // compiles the route
    for (const name of ['UPSTASH_REDIS_URL', 'UPSTASH_REDIS_TOKEN', 'DISCORD_BOT_TOKEN']) {
      savedEnv[name] = process.env[name]
      process.env[name] = 'test'
    }
    replaceModule('@upstash/redis', {
      Redis: class {
        async set(key: string, value: string) {
          if (keys.has(key)) return null
          keys.set(key, value)
          return 'OK'
        }
        async del(key: string) {
          keys.delete(key)
        }
      },
    })
    replaceModule('../middleware/rateLimit', {
      rateLimit: async (_req: any, _res: any, next: () => void) => next(),
    })
    replaceModule('../lib/thirdweb/serverClient', { serverClient: {} })
    replaceModule('../lib/tableland/queryTable', {
      __esModule: true,
      default: async (_chain: unknown, statement: string) =>
        /FROM CONTRIBUTIONS/i.test(statement) ? [row] : [],
    })
    reload('../lib/contributions/getOnchainContributions')
    reload('../lib/contributions/notifyNewContributions')
    handler = reload('../pages/api/contributions/notify').default
  })

  after(() => {
    for (const [file, original] of replaced) {
      if (original) require.cache[file] = original
      else delete require.cache[file]
    }
    for (const [name, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    global.fetch = originalFetch
  })

  beforeEach(() => {
    row = { ...ROW, createdAt: Math.floor(Date.now() / 1000) }
    discordOk = true
    posted = []
    keys.clear()
    global.fetch = (async (url: string, init: any) => {
      posted.push({ url, body: JSON.parse(init.body) })
      return { ok: discordOk, status: 500, text: async () => '' }
    }) as any
  })

  async function call() {
    const res: any = {
      status(code: number) {
        res.statusCode = code
        return res
      },
      json(body: unknown) {
        res.body = body
        return res
      },
    }
    await handler({ method: 'POST', body: { id: 7 }, headers: {} }, res)
    return { status: res.statusCode, body: res.body }
  }

  it('announces a new onchain row once', async () => {
    expect(await call()).to.deep.equal({ status: 200, body: { posted: true } })
    expect(await call()).to.deep.equal({ status: 200, body: { posted: false, duplicate: true } })
    expect(posted).to.have.length(1)
    expect(posted[0].url).to.match(/discord\.com\/api\/v10\/channels\/\d+\/messages$/)
    expect(posted[0].body.content).to.include('**Lunar demo** · Community Growth & Engagement')
    expect(posted[0].body.allowed_mentions).to.deep.equal({ parse: [] })
  })

  it('skips a row older than a day', async () => {
    row.createdAt -= 25 * 60 * 60
    expect(await call()).to.deep.equal({ status: 200, body: { posted: false } })
    expect(posted).to.have.length(0)
  })

  it('can be retried after Discord fails', async () => {
    const originalError = console.error
    console.error = () => {}
    try {
      discordOk = false
      expect((await call()).status).to.equal(502)
    } finally {
      console.error = originalError
    }
    discordOk = true
    expect((await call()).body).to.deep.equal({ posted: true })
  })
})

describe('contribution Discord link previews', () => {
  it('brackets bare URLs so Discord shows no preview', () => {
    expect(suppressLinkPreviews('https://www.youtube.com/watch?v=DczVqy4fAYQ')).to.equal(
      '<https://www.youtube.com/watch?v=DczVqy4fAYQ>'
    )
    expect(suppressLinkPreviews('see https://a.com/x, and http://b.org.')).to.equal(
      'see <https://a.com/x>, and <http://b.org>.'
    )
  })

  it('leaves already-bracketed URLs alone', () => {
    expect(suppressLinkPreviews('<https://a.com/x>')).to.equal('<https://a.com/x>')
  })

  it('handles masked links and wiki-style parens', () => {
    expect(suppressLinkPreviews('[demo](https://a.com/x)')).to.equal('[demo](<https://a.com/x>)')
    expect(suppressLinkPreviews('https://en.wikipedia.org/wiki/Moon_(disambiguation)')).to.equal(
      '<https://en.wikipedia.org/wiki/Moon_(disambiguation)>'
    )
    expect(suppressLinkPreviews('**https://a.com**')).to.equal('**<https://a.com>**')
  })

  it('brackets a link that lands in the summary, including ours', () => {
    const content = buildContent({
      name: 'Ada',
      title: '',
      area: '',
      description: 'Watch https://youtu.be/abc and read https://blog.example.com/post.',
      links: 'www.example.com/video',
      walletAddress: '0x1234567890abcdef1234567890abcdef12345678',
      timestamp: '10/6/2026 15:44:02',
    } as Contribution)
    expect(content).to.include('<https://youtu.be/abc>')
    expect(content).to.include('<https://blog.example.com/post>.')
    expect(content).to.match(/Read it → <https?:\/\/[^\s>]+\/contributions>/)
    expect(content).to.not.include('example.com/video')
    expect(content).to.not.match(/(^|[^<])https?:\/\//m)
  })
})

describe('contribution Discord summary', () => {
  const wallet = '0x1234567890abcdef1234567890abcdef12345678'

  it('posts the title and area, and leaves the write-up off the message', () => {
    const content = buildContent({
      name: 'Ada',
      title: 'Lunar demo',
      area: 'Content Creation & Marketing (e.g., articles, social media)',
      description: 'A long write-up that belongs on the contributions page, not in general.',
      links: 'www.example.com/video',
      walletAddress: wallet,
      timestamp: '10/6/2026 15:44:02',
    } as Contribution)
    const [heading, summary, link] = content.split('\n')
    expect(heading).to.equal('## New contribution from **Ada**')
    expect(summary).to.equal('**Lunar demo** · Content Creation & Marketing')
    expect(link).to.match(/^Read it → <https?:\/\/[^\s>]+\/contributions>$/)
    expect(content.split('\n')).to.have.length(3)
    expect(content).to.not.include('long write-up')
    expect(content).to.not.include('example.com/video')
    expect(content).to.not.include('articles, social media')
  })

  it('uses the first sentence when a form row has no title', () => {
    const content = buildContent({
      name: 'Anonymous',
      area: 'community',
      description:
        'Hosted the weekly call and wrote the notes. Then I moderated for three hours and rewrote the onboarding guide.',
      links: 'https://example.com/notes',
      walletAddress: wallet,
      timestamp: '10/6/2026 15:44:02',
    } as Contribution)
    expect(content).to.include('## New contribution from **0x1234…5678**')
    expect(content).to.include(
      '**Hosted the weekly call and wrote the notes.** · Community Growth & Engagement'
    )
    expect(content).to.not.include('onboarding guide')
    expect(content).to.not.include('example.com/notes')
  })

  it('skips a short abbreviation and still caps a run-on description', () => {
    const notes = buildContent({
      name: 'Ada',
      area: '',
      description:
        'Dr. Ada hosted the weekly call and wrote the notes. The rest stays on the site.',
      links: '',
      walletAddress: wallet,
      timestamp: '10/6/2026 15:44:02',
    } as Contribution)
    expect(notes).to.include('**Dr. Ada hosted the weekly call and wrote the notes.**')
    expect(notes).to.not.include('stays on the site')

    const runOn = `shipped the payload integration ${'and more '.repeat(40)}`.trim()
    const content = buildContent({
      name: 'Ada',
      area: 'space',
      description: runOn,
      links: '',
      walletAddress: wallet,
      timestamp: '10/6/2026 15:44:02',
    } as Contribution)
    expect(content).to.include('**shipped the payload integration')
    expect(content).to.include('…** · Space Exploration & Research')
    expect(content).to.not.include(runOn)
    expect(content.length).to.be.lessThan(400)
  })

  it('falls back to Someone when the row has no name or wallet', () => {
    const content = buildContent({
      name: '',
      area: '',
      description: '',
      links: '',
      walletAddress: '',
      timestamp: '',
    } as Contribution)
    expect(content.startsWith('## New contribution from **Someone**\nRead it → ')).to.equal(true)
  })
})
