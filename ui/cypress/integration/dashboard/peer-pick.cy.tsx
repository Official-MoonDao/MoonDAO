import type { FeedPost } from '@/lib/dashboard/types'
import PeerPick from '@/components/home/dashboard/PeerPick'

const card = (id: string, title: string) => ({
  id,
  title,
  areas: [],
  description: 'What was done.',
  links: ['https://example.com/work'],
  submittedAt: null,
})
const matchup = (ids: [string, string], extra = {}) => ({
  matchupId: 'm1',
  cards: [card(ids[0], 'Rover wheels'), card(ids[1], 'Dust shield')],
  votesToday: 0,
  maxVotesPerDay: 25,
  ...extra,
})
const named: FeedPost[] = [{ key: 'chain:9', kind: 'work', at: 1, faces: [{ name: 'Ada' }] }]

// Signed requests wait for Privy, which isn't running here.
const request = (url: string, init?: RequestInit) => fetch(url, init)

describe('<PeerPick />', () => {
  beforeEach(() => cy.mountNextRouter('/dashboard'))

  it('saves a pick, then says whose work it was', () => {
    cy.intercept('GET', '/api/contributions/matchup*', { body: matchup(['chain:1', 'chain:2']) })
    cy.intercept('POST', '/api/contributions/matchup', {
      body: { authors: { 'chain:2': { name: 'Grace', profileUrl: null, image: null } } },
    }).as('pick')
    cy.mount(<PeerPick address="0xABC" posts={named} request={request} />)

    cy.contains('Grace').should('not.exist')
    cy.contains('Read all').click()
    cy.contains('a', 'example.com/work').should('be.visible')
    cy.contains('button', 'This one').should('be.visible')
    cy.get('button:contains("This one")').eq(1).click()
    cy.wait('@pick')
      .its('request.body')
      .should('deep.equal', { voter: '0xabc', matchupId: 'm1', winnerId: 'chain:2' })
    cy.contains("That was Grace's work")
    cy.contains('a', 'Compare more').should('have.attr', 'href', '/contributions/evaluate')
  })

  it('passes over a pair whose author the feed already names', () => {
    let calls = 0
    cy.intercept('GET', '/api/contributions/matchup*', (req) => {
      calls += 1
      req.reply(matchup(calls === 1 ? ['chain:9', 'chain:2'] : ['chain:1', 'chain:2']))
    })
    cy.mount(<PeerPick address="0xABC" posts={named} request={request} />)
    cy.contains('Rover wheels').then(() => expect(calls).to.equal(2))
  })

  it('keeps the choice open when saving fails, and shows nothing without a pair', () => {
    cy.intercept('GET', '/api/contributions/matchup*', { body: matchup(['chain:1', 'chain:2']) })
    cy.intercept('POST', '/api/contributions/matchup', { statusCode: 503, body: {} })
    cy.mount(<PeerPick address="0xABC" posts={named} request={request} />)
    cy.contains('button', 'Neither').click()
    cy.get('[role="alert"]').should('contain', 'was not saved')

    cy.intercept('GET', '/api/contributions/matchup*', { statusCode: 401, body: {} }).as('no')
    cy.mount(<PeerPick address="0xDEF" posts={named} request={request} />)
    cy.wait('@no')
    cy.get('[data-testid="peer-pick"]').should('not.exist')
  })
})
