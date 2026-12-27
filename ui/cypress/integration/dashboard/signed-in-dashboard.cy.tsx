import TestnetProviders from '@/cypress/mock/TestnetProviders'
import type { DashboardProps, FeedPost } from '@/lib/dashboard/types'
import SignedInDashboard from '@/components/home/SignedInDashboard'

const post = (n: number, extra: Partial<FeedPost> = {}): FeedPost => ({
  key: `chain:${n}`,
  kind: 'work',
  at: Date.now() - n * 3600_000,
  faces: [{ name: `Builder ${n}`, href: `/citizen/builder-${n}` }],
  title: `Rover part ${n}`,
  body: 'Printed and tested it.',
  href: `https://example.com/${n}`,
  ...extra,
})

const props: DashboardProps = {
  feed: [
    post(1),
    {
      key: 'citizens-1',
      kind: 'citizens',
      at: Date.now() - 2 * 3600_000,
      faces: [
        { name: 'Grace', href: '/citizen/grace-2' },
        { name: 'Mae', href: '/citizen/mae-3' },
      ],
    },
    ...[3, 4, 5, 6, 7].map((n) => post(n)),
  ],
  jobs: [{ id: 7, title: 'Rover Engineer', detail: 'Remote' }],
  listings: [{ id: 9, title: 'Mission patch', price: '10 USDC' }],
  proposals: { open: 0, inReview: 0 },
  contributionCycle: 20264,
  nextEvent: {
    name: 'Demo Day',
    startAt: '2030-01-10T20:00:00Z',
    url: 'https://lu.ma/demo-day',
  },
  counts: { citizens: 263, countries: 43, teams: 26, jobs: 5, activeProjects: 13 },
}

const complete = {
  id: 1,
  metadata: {
    id: '1',
    name: 'Ada',
    description: 'Building a lunar computer.',
    attributes: [{ trait_type: 'location', value: 'London' }],
  },
}
const unfinished = { id: 1, metadata: { id: '1', name: 'Ada', attributes: [] } }

function mountDashboard(citizen: any = complete, extra: Partial<DashboardProps> = {}) {
  cy.mount(
    <TestnetProviders citizen={citizen}>
      <SignedInDashboard {...props} {...extra} />
    </TestnetProviders>
  )
}

describe('SignedInDashboard', () => {
  beforeEach(() => {
    window.localStorage.clear()
    cy.mountNextRouter('/dashboard')
    cy.intercept('GET', '/api/operator/phase-status', { statusCode: 503, body: {} })
  })

  it('opens with a place to share work, then opportunities and posts', () => {
    mountDashboard()
    cy.get('[data-testid="dashboard-composer"]')
      .should('have.attr', 'href')
      .and('match', /^\/contributions/)
    cy.get('[data-testid="opportunity-job-7"]').should('have.attr', 'href', '/jobs/7')
    cy.get('[data-testid="opportunity-listing-9"]').should('contain', '10 USDC')
    cy.get('[data-testid="post-citizens"]')
      .should('contain', 'Grace and Mae')
      .and('contain', 'Joined MoonDAO')
    cy.contains('a', 'Builder 1').should('have.attr', 'href', '/citizen/builder-1')
    cy.contains('a', 'Citizens').should('contain', '263')
  })

  it('shows a few posts, then the rest on request', () => {
    mountDashboard()
    cy.get('article').should('have.length', 5)
    cy.contains('a', "Read this week's summary").should('not.exist')
    cy.contains('button', 'Show more').click()
    cy.get('article').should('have.length', 7)
    cy.contains('a', "Read this week's summary").should('have.attr', 'href', '/this-week')
  })

  it('never repeats the pinned action among the opportunities', () => {
    cy.intercept('GET', '/api/operator/phase-status', {
      body: {
        livePhase: 'member',
        flags: { isIntake: false, isSenateVote: false, isMemberVote: true, isRewardsCycle: false },
      },
    })
    mountDashboard(complete, { proposals: { open: 3, inReview: 0 } })
    cy.get('[data-testid="opportunity-vote"], [data-step="vote"]').should('have.length', 1)
  })

  it('asks a new citizen to introduce themselves until they say not now', () => {
    mountDashboard(unfinished)
    cy.get('[data-testid="next-step"]').should('have.attr', 'data-step', 'introduce')
    cy.contains('a', 'Complete your profile').should('have.attr', 'href', '/citizen/edit')
    cy.contains('button', 'Not now').click()
    cy.contains('Introduce yourself').should('not.exist')

    mountDashboard(unfinished)
    cy.get('[data-testid="dashboard-composer"]').should('be.visible')
    cy.get('[data-step="introduce"]').should('not.exist')
  })

  it('leaves out anything it could not read', () => {
    mountDashboard(complete, {
      feed: [],
      jobs: [],
      listings: [],
      nextEvent: null,
      contributionCycle: null,
      counts: { citizens: 0, countries: 0, teams: 0, jobs: 0, activeProjects: 0 },
    })
    cy.contains('a', 'Citizens').invoke('text').should('equal', 'Citizens')
    cy.get('article').should('not.exist')
    cy.contains('h2', 'Latest').should('not.exist')
    cy.get('[data-testid^="opportunity-job"]').should('not.exist')
    cy.get('[data-testid="opportunity-event"]').should('not.exist')
    cy.contains('Claim rewards').should('not.exist')
    cy.contains('voting power').should('not.exist')
    cy.get('#content-container-section iframe').should('not.exist')
    cy.get('canvas').should('not.exist')
  })
})
