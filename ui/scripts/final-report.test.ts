import { expect } from 'chai'
import { loadFinalReport } from '../lib/project/finalReport'
import { withoutTitle } from '../lib/project/proposalText'
import { voteChoice } from '../lib/proposals/voteChoice'

describe('final report', () => {
  const original = global.fetch
  afterEach(() => {
    global.fetch = original
  })

  const answer = (reply: (url: string) => Response) => {
    const asked: string[] = []
    global.fetch = (async (url: any) => {
      asked.push(String(url))
      return reply(String(url))
    }) as any
    return asked
  }

  it("asks MoonDAO's gateway first", async () => {
    const asked = answer(() => new Response('# Report'))
    expect(await loadFinalReport('ipfs://abc')).to.equal('# Report')
    expect(asked).to.have.length(1)
    expect(asked[0]).to.not.contain('ipfs.io')
  })

  it('falls back to the public one', async () => {
    const asked = answer((url) =>
      url.includes('ipfs.io') ? new Response('# Report') : new Response('', { status: 504 })
    )
    expect(await loadFinalReport('ipfs://abc')).to.equal('# Report')
    expect(asked[1]).to.equal('https://ipfs.io/ipfs/abc')
  })

  it("never returns a gateway's error page as the report", async () => {
    answer(() => new Response('<h1>Gateway timeout</h1>', { status: 504 }))
    let failed = false
    await loadFinalReport('ipfs://abc').catch(() => (failed = true))
    expect(failed).to.equal(true)
  })

  it("leaves out a first line that repeats the page's title", () => {
    expect(withoutTitle('\uFEFF# Rover: Final Report\n\n## Results', 'Rover')).to.equal(
      '## Results'
    )
    expect(withoutTitle('# Results\n\nIt drove.', 'Rover')).to.equal('# Results\n\nIt drove.')
  })
})

describe('vote choice', () => {
  it('reads a vote in either form it is stored in', () => {
    expect(voteChoice({ '1': 100 })).to.equal('For')
    expect(voteChoice('{"2":100}')).to.equal('Against')
    expect(voteChoice({ '1': 30, '3': 70 })).to.equal('Abstained')
  })

  it('has none for anything else', () => {
    for (const vote of [undefined, null, '', '{', {}, { '1': 0 }, { kind: 'snapshot' }]) {
      expect(voteChoice(vote)).to.equal(null)
    }
  })
})
