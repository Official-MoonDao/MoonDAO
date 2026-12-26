import TestnetProviders from '@/cypress/mock/TestnetProviders'
import type { DashboardProps } from '@/lib/dashboard/types'
import SignedInDashboard from '@/components/home/SignedInDashboard'

const nowSeconds = Math.floor(Date.now() / 1000)

const props: DashboardProps = {
  newestCitizens: [{ id: 1, name: 'Ada', mintTimestamp: nowSeconds - 3600 }],
  newestTeams: [],
  newestListings: [],
  newestJobs: [{ id: 7, title: 'Rover Engineer', timestamp: nowSeconds - 7200 }],
  proposals: [{ id: 280, name: 'Lunar Greenhouse', stage: 'member-vote' }],
  nextEvent: {
    name: 'Demo Day',
    startAt: '2030-01-10T20:00:00Z',
    url: 'https://lu.ma/demo-day',
  },
  counts: { citizens: 263, countries: 43, teams: 26, jobs: 5, activeProjects: 13 },
}

describe('SignedInDashboard', () => {
  beforeEach(() => {
    cy.mountNextRouter('/dashboard')
    cy.intercept('GET', '/api/contributions/matchup-standings', {
      body: { cycleId: 20264, standings: [], contributors: [] },
    })
    cy.mount(
      <TestnetProviders citizen={{ id: 1, metadata: { id: '1', name: 'Ada' } }}>
        <SignedInDashboard {...props} />
      </TestnetProviders>
    )
  })

  it('shows one action per panel and links out for the rest', () => {
    cy.contains('a', 'Submit a contribution').should('have.attr', 'href', '/contributions')
    cy.contains('a', 'Evaluate your peers').should('have.attr', 'href', '/contributions/evaluate')
    cy.contains('a', 'Lunar Greenhouse').should('contain', 'Vote now')
    cy.contains('a', 'Propose a project').should('have.attr', 'href', '/proposals')
    cy.contains('a', 'All quests').should('have.attr', 'href', '/quests')
    cy.contains('a', "Read this week's summary").should('have.attr', 'href', '/this-week')
    cy.contains('Demo Day')
    cy.contains('263 citizens')
    cy.contains('a', 'Rover Engineer')
  })

  it('leaves out rewards and balances when there are none, and embeds nothing', () => {
    cy.contains('Submit a contribution')
    cy.contains('Claim rewards').should('not.exist')
    cy.contains('voting power').should('not.exist')
    cy.contains('Live from Discord').should('not.exist')
    cy.get('#content-container-section iframe').should('not.exist')
    cy.get('canvas').should('not.exist')
  })
})
