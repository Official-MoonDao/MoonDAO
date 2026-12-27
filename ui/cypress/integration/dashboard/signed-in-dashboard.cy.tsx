import TestnetProviders from '@/cypress/mock/TestnetProviders'
import type { DashboardProps } from '@/lib/dashboard/types'
import SignedInDashboard from '@/components/home/SignedInDashboard'

const nowSeconds = Math.floor(Date.now() / 1000)

const props: DashboardProps = {
  newestCitizens: [{ id: 1, name: 'Ada', mintTimestamp: nowSeconds - 3600 }],
  newestTeams: [],
  newestListings: [],
  newestJobs: [{ id: 7, title: 'Rover Engineer', timestamp: nowSeconds - 7200 }],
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

  it('leads with one action and links out for the rest', () => {
    mountDashboard()
    cy.get('[data-testid="next-step"] a').first().should('have.attr', 'href')
    cy.get('[data-testid="take-part-quests"]').should('have.attr', 'href', '/quests')
    cy.get('[data-testid="take-part-invite"]').should('have.attr', 'href', '/invite')
    cy.contains('a', 'See the whole week').should('have.attr', 'href', '/this-week')
    cy.contains('a', 'Demo Day').should('have.attr', 'href', 'https://lu.ma/demo-day')
    cy.contains('a', 'Citizens').should('contain', '263')
    cy.contains('a', 'Rover Engineer')
  })

  it('never lists the leading action a second time', () => {
    mountDashboard()
    cy.get('[data-testid="next-step"]')
      .invoke('attr', 'data-step')
      .then((step) => {
        cy.get(`[data-testid="take-part-${step}"]`).should('not.exist')
      })
  })

  it('asks a new citizen to introduce themselves until they say not now', () => {
    mountDashboard(unfinished)
    cy.get('[data-testid="next-step"]').should('have.attr', 'data-step', 'introduce')
    cy.contains('a', 'Complete your profile').should('have.attr', 'href', '/citizen/edit')
    cy.contains('button', 'Not now').click()
    cy.contains('Introduce yourself').should('not.exist')

    mountDashboard(unfinished)
    cy.get('[data-testid="next-step"]').should('not.have.attr', 'data-step', 'introduce')
  })

  it('leaves out anything it could not read', () => {
    mountDashboard(complete, {
      newestCitizens: [],
      newestJobs: [],
      nextEvent: null,
      contributionCycle: null,
      counts: { citizens: 0, countries: 0, teams: 0, jobs: 0, activeProjects: 0 },
    })
    cy.contains('a', 'Citizens').invoke('text').should('equal', 'Citizens')
    cy.contains('RSVP').should('not.exist')
    cy.contains('Claim rewards').should('not.exist')
    cy.contains('voting power').should('not.exist')
    cy.get('#content-container-section iframe').should('not.exist')
    cy.get('canvas').should('not.exist')
  })
})
