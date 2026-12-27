import { expect } from 'chai'
import { citizenPosts, mergeFeed, townHallPost, workPost } from '../../../lib/dashboard/feed'
import { opportunities, OPPORTUNITIES_SHOWN } from '../../../lib/dashboard/opportunities'

const DAY = 86_400
const entry = (over = {}) =>
  ({
    key: 'chain:1',
    source: 'onchain',
    id: 1,
    cycleId: 20264,
    wallet: '0xabc',
    name: '0xabc…',
    title: 'Drone tests',
    description: 'Flew drones over the station.',
    area: 'research',
    links: ['https://example.com/a'],
    createdAt: 1_798_000_000,
    ...over,
  } as any)

describe('dashboard feed', () => {
  it("shows a contribution under its author's citizen name, with their picture", () => {
    const post = workPost(entry(), {
      name: 'Ada',
      profileUrl: '/citizen/ada-1',
      image: 'https://example.com/ada.png',
    })
    expect(post.faces).to.deep.equal([
      { name: 'Ada', href: '/citizen/ada-1', image: 'https://example.com/ada.png' },
    ])
    expect(post.title).to.equal('Drone tests')
    expect(post.href).to.equal('https://example.com/a')
    expect(post.videoStill).to.equal(undefined)
  })

  it('previews a linked video, wherever it is among the links', () => {
    const post = workPost(
      entry({ links: ['https://example.com/a', 'https://youtu.be/IYywln0tJNQ?si=x'] })
    )
    expect(post.videoStill).to.equal('https://img.youtube.com/vi/IYywln0tJNQ/hqdefault.jpg')
    expect(post.href).to.equal('https://youtu.be/IYywln0tJNQ?si=x')
  })

  it('drops a title that only repeats the description, and links that are not web pages', () => {
    const post = workPost(entry({ title: 'Flew drones…', links: ['javascript:alert(1)'] }))
    expect(post.title).to.equal(undefined)
    expect(post.href).to.equal(undefined)
  })

  it('puts citizens who joined in the same week in one post', () => {
    const at = 1_798_000_000
    const posts = citizenPosts([
      { id: 3, name: 'Cy', mintTimestamp: at },
      { id: 2, name: 'Bo', mintTimestamp: at - DAY },
      { id: 1, name: 'Al', mintTimestamp: at - 20 * DAY },
      { id: 0, name: 'No date', mintTimestamp: undefined },
    ])
    expect(posts.map((p) => p.faces.map((f) => f.name))).to.deep.equal([['Cy', 'Bo'], ['Al']])
  })

  it('merges newest first, up to a limit, leaving out posts without a date', () => {
    const undated = townHallPost({ id: '9', title: 'x', content: '', publishedAt: 'bad' } as any)
    const posts = [entry({ key: 'a', createdAt: 1 }), entry({ key: 'b', createdAt: 3 })]
      .map((e) => workPost(e))
      .concat(undated, workPost(entry({ key: 'c', createdAt: 2 })))
    expect(mergeFeed(posts, 2).map((p) => p.key)).to.deep.equal(['b', 'c'])
    expect(mergeFeed(posts, 9)).to.have.length(3)
  })
})

describe('dashboard opportunities', () => {
  const now = Date.UTC(2026, 11, 27)
  const base = {
    pinned: 'contribute' as const,
    voting: false,
    canVote: true,
    proposals: { open: 0, inReview: 0 },
    pitch: { deadline: 'January 14', budgetUsd: 10_000, maxUsd: 2_500 },
    nextEvent: null,
    jobs: [
      { id: 1, title: 'Engineer', detail: 'Remote' },
      { id: 2, title: 'Writer', detail: 'Remote' },
    ],
    listings: [{ id: 5, title: 'Patch', price: '10 USDC' }],
    claimableQuests: 0,
    frankSeatOpen: true,
    now,
  }
  const keys = (over = {}) => opportunities({ ...base, ...over }).map((c) => c.key)

  it('mixes the kinds before repeating one', () => {
    expect(keys()).to.deep.equal(['pitch', 'job-1', 'frank', 'listing-5', 'job-2'])
  })

  it('never repeats what is pinned at the top', () => {
    expect(keys({ pinned: 'pitch' })).to.not.include('pitch')
    const vote = { voting: true, proposals: { open: 3, inReview: 0 } }
    expect(keys({ ...vote, pinned: 'vote' })).to.not.include('vote')
    expect(keys(vote)[0]).to.equal('vote')
  })

  it('sends someone without voting power to get some', () => {
    const [card] = opportunities({
      ...base,
      voting: true,
      canVote: false,
      proposals: { open: 3, inReview: 0 },
    })
    expect(card.href).to.equal('/lock')
  })

  it('leads with an event this week, and drops one that has started', () => {
    const event = (startAt: string) => ({ nextEvent: { name: 'Town Hall', startAt, url: '/x' } })
    expect(keys(event('2026-12-30T20:00:00Z'))[0]).to.equal('event')
    expect(keys(event('2026-12-20T20:00:00Z'))).to.not.include('event')
  })

  it('stays short, and is empty when nothing could be read', () => {
    expect(
      keys({ claimableQuests: 2, nextEvent: { name: 'T', startAt: '2026-12-30', url: '/x' } })
    ).to.have.length(OPPORTUNITIES_SHOWN)
    expect(keys({ jobs: [], listings: [], pitch: null, frankSeatOpen: false })).to.deep.equal([])
  })
})
