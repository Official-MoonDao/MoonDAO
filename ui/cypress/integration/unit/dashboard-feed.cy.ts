import { expect } from 'chai'
import {
  announcementPost,
  backingPosts,
  citizenPosts,
  mergeFeed,
  newsPost,
  townHallPost,
  workPost,
} from '../../../lib/dashboard/feed'
import { listNames, opportunities, OPPORTUNITIES_SHOWN } from '../../../lib/dashboard/opportunities'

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
    expect(post.picture).to.equal(undefined)
  })

  it('previews a linked video, wherever it is among the links', () => {
    const post = workPost(
      entry({ links: ['https://example.com/a', 'https://youtu.be/IYywln0tJNQ?si=x'] })
    )
    expect(post.video).to.equal(true)
    expect(post.picture).to.equal('https://img.youtube.com/vi/IYywln0tJNQ/hqdefault.jpg')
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

  it('keeps the latest of each kind when one kind is busy', () => {
    const work = [9, 8, 7].map((n) => workPost(entry({ key: `w${n}`, createdAt: n * 1e6 })))
    const news = newsPost({ slug: 'old', title: 'Old', description: '', date: '1970-01-02' } as any)
    expect(mergeFeed([...work, news], 2).map((p) => p.key)).to.deep.equal(['w9', 'news-old'])
  })

  describe('announcements', () => {
    const message = (over = {}) => ({
      id: '5',
      channel_id: '7',
      timestamp: '2026-12-20T10:00:00Z',
      author: { id: '1', username: 'ada', global_name: 'Ada', avatar: 'abc' },
      content: '@everyone Town Hall\n\n\nstarts now',
      ...over,
    })

    it('shows who posted, the text and a link to Discord', () => {
      const post = announcementPost(message(), '99')!
      expect(post.faces[0].name).to.equal('Ada')
      expect(post.body).to.equal('Town Hall\nstarts now')
      expect(post.href).to.equal('https://discord.com/channels/99/7/5')
    })

    it('shows pictures only from Discord itself', () => {
      const image = (url: string) =>
        announcementPost(message({ attachments: [{ url, content_type: 'image/png' }] }), '99')!
          .picture
      expect(image('https://cdn.discordapp.com/a.png')).to.equal('https://cdn.discordapp.com/a.png')
      expect(image('https://cdn.discordapp.com.example.com/a.png')).to.equal(undefined)
    })

    it('is left out when the bot could not read it', () => {
      expect(announcementPost(message({ content: '' }), '99')).to.equal(null)
    })
  })

  describe('mission backers', () => {
    const at = Date.UTC(2026, 11, 20)
    const gift = (from: string, over = {}) => ({
      projectId: '73',
      missionId: '4',
      missionName: '',
      from,
      amountWei: '5000000000000000',
      timestamp: at,
      ...over,
    })
    const missions = { '73': { name: 'Fly with Frank' } }
    const ada = { name: 'Ada', profileUrl: '/citizen/ada-1', image: null }

    it('names citizens and counts everyone else', () => {
      const [post] = backingPosts([gift('0xA'), gift('0xb'), gift('0xb'), gift('0xc')], missions, {
        '0xa': ada,
        '0xb': { name: 'Anonymous', profileUrl: null, image: null },
      })
      expect(post.faces.map((f) => f.name)).to.deep.equal(['Ada'])
      expect(post.others).to.equal(2)
      expect(post.href).to.equal('/mission/4')
    })

    it('leaves out test payments, hidden missions and posts with nobody to name', () => {
      expect(
        backingPosts([gift('0xa', { amountWei: '1' })], missions, { '0xa': ada })
      ).to.deep.equal([])
      expect(
        backingPosts([gift('0xa', { projectId: '49' })], missions, { '0xa': ada })
      ).to.deep.equal([])
      expect(backingPosts([gift('0xa')], missions, {})).to.deep.equal([])
    })
  })
})

describe('dashboard opportunities', () => {
  const now = Date.UTC(2026, 11, 27)
  const open = ['Ace', 'Bolt', 'Cy'].map((name, i) => ({ mdp: i, name }))
  const base = {
    pinned: 'contribute' as const,
    voting: false,
    canVote: true,
    proposals: { open: [], inReview: [] },
    settledIn: true,
    inviteReward: '$20',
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
    expect(keys()).to.deep.equal(['pitch', 'job-1', 'invite', 'frank'])
  })

  it('never repeats what is pinned at the top', () => {
    expect(keys({ pinned: 'pitch' })).to.not.include('pitch')
    const vote = { voting: true, proposals: { open, inReview: [] } }
    expect(keys({ ...vote, pinned: 'vote' })).to.not.include('vote')
    expect(keys(vote)[0]).to.equal('vote')
  })

  it('sends someone without voting power to get some', () => {
    const [card] = opportunities({
      ...base,
      voting: true,
      canVote: false,
      proposals: { open, inReview: [] },
    })
    expect(card.href).to.equal('/lock')
  })

  it('leads with an event this week, and drops one that has started', () => {
    const event = (startAt: string) => ({ nextEvent: { name: 'Town Hall', startAt, url: '/x' } })
    expect(keys(event('2026-12-30T20:00:00Z'))[0]).to.equal('event')
    expect(keys(event('2026-12-20T20:00:00Z'))).to.not.include('event')
  })

  it('stays short, and keeps only the invite when nothing could be read', () => {
    expect(
      keys({ claimableQuests: 2, nextEvent: { name: 'T', startAt: '2026-12-30', url: '/x' } })
    ).to.have.length(OPPORTUNITIES_SHOWN)
    expect(keys({ jobs: [], listings: [], pitch: null, frankSeatOpen: false })).to.deep.equal([
      'invite',
    ])
  })

  it('does not ask someone brand new to bring a friend', () => {
    expect(keys({ settledIn: false })).to.deep.equal(['pitch', 'job-1', 'frank', 'listing-5'])
  })

  it('names the proposals', () => {
    expect(listNames(open)).to.equal('Ace, Bolt and 1 more')
    expect(listNames(open.slice(0, 2))).to.equal('Ace and Bolt')
    const cards = opportunities({ ...base, proposals: { open: [], inReview: open.slice(0, 1) } })
    expect(cards.find((c) => c.key === 'review')).to.include({ title: 'Ace', href: '/project/0' })
  })
})
