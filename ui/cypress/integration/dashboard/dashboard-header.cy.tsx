import { SWRConfig } from 'swr'
import { ThirdwebProvider } from 'thirdweb/react'
import CitizenContext from '@/lib/citizen/citizen-context'
import DashboardHeader from '@/components/home/DashboardHeader'
import '../../../styles/globals.css'

const DAY = 24 * 60 * 60

const completeProfile = {
  id: 270,
  metadata: {
    id: 270,
    name: 'Ada Lovelace',
    description: 'Building a lunar computer.',
    image: '',
    attributes: [{ trait_type: 'location', value: 'London' }],
  },
}
const newProfile = {
  ...completeProfile,
  metadata: { ...completeProfile.metadata, description: '', attributes: [] },
}

function stubTrialEnd(response: any) {
  cy.intercept('GET', '/api/citizen/trial-end*', response).as('trialEnd')
}

function mountHeader({
  citizen = completeProfile,
  daysLeft = 200,
  onOpenTour = () => {},
}: any = {}) {
  cy.mount(
    <SWRConfig value={{ provider: () => new Map() }}>
      <ThirdwebProvider>
        <CitizenContext.Provider
          value={
            {
              citizen,
              subscriptionExpiresAt: Math.floor(Date.now() / 1000) + daysLeft * DAY,
            } as any
          }
        >
          <DashboardHeader citizen={citizen} onOpenTour={onOpenTour} />
        </CitizenContext.Provider>
      </ThirdwebProvider>
    </SWRConfig>
  )
}

describe('<DashboardHeader />', () => {
  beforeEach(() => {
    window.localStorage.clear()
    stubTrialEnd({ body: { trialEndsAt: null } })
    cy.mountNextRouter('/dashboard')
  })

  it('shows only the profile and the tour once the profile is complete', () => {
    const onOpenTour = cy.stub().as('onOpenTour')
    mountHeader({ onOpenTour })

    cy.get('[data-testid="dashboard-header"]').within(() => {
      cy.get('a').should('have.length', 1)
      cy.get('button').should('have.length', 1).and('contain', 'Tour Dashboard').click()
    })
    cy.get('@onOpenTour').should('have.been.calledOnce')
  })

  it('opens the profile from the avatar and the name', () => {
    mountHeader()

    cy.get('[data-testid="dashboard-profile-link"]')
      .should('have.attr', 'href', '/citizen/ada-lovelace-270')
      .and('contain', 'Ada Lovelace')
  })

  it('asks a new citizen to complete their profile until they dismiss it', () => {
    mountHeader({ citizen: newProfile })

    cy.get('[data-testid="dashboard-complete-profile"] a').should(
      'have.attr',
      'href',
      '/citizen/ada-lovelace-270?edit=1'
    )
    cy.get('[aria-label="Dismiss"]').click()
    cy.get('[data-testid="dashboard-complete-profile"]').should('not.exist')

    mountHeader({ citizen: newProfile })
    cy.get('[data-testid="dashboard-profile-link"]').should('be.visible')
    cy.get('[data-testid="dashboard-complete-profile"]').should('not.exist')
  })

  it('holds the alert on a free month until its last 7 days', () => {
    const endsIn = (days: number) => Math.floor(Date.now() / 1000) + days * DAY

    stubTrialEnd({ body: { trialEndsAt: endsIn(30) } })
    mountHeader({ daysLeft: 30 })
    cy.wait('@trialEnd').its('request.url').should('contain', 'tokenId=270')
    cy.get('[data-testid="dashboard-profile-link"]').should('be.visible')
    cy.get('[data-testid="citizen-renewal-status"]').should('not.exist')

    mountHeader({ daysLeft: 7 })
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', '7 days left')
  })

  it('still alerts at 30 days when the free month cannot be looked up', () => {
    stubTrialEnd({ statusCode: 503, body: {} })
    mountHeader({ daysLeft: 12 })

    cy.wait('@trialEnd')
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', '12 days left')
  })

  it('offers to extend citizenship only in the last 30 days', () => {
    mountHeader({ daysLeft: 31 })
    cy.get('[data-testid="dashboard-profile-link"]').should('be.visible')
    cy.get('[data-testid="citizen-renewal-status"]').should('not.exist')

    mountHeader({ daysLeft: 12 })
    cy.get('[data-testid="citizen-renewal-date"]').should('contain', '12 days left')
    cy.get('[data-testid="citizen-renew-button"]').should('contain', 'Extend Citizenship')
  })

  it('fits a phone with every item showing', () => {
    // A 360px phone less the page's own margins.
    cy.viewport(296, 640)
    mountHeader({ citizen: newProfile, daysLeft: 12 })

    cy.get('[data-testid="citizen-renewal-status"]').should('be.visible')
    cy.get('[data-testid="dashboard-header"]').should(($el) => {
      expect($el[0].scrollWidth).to.be.at.most($el[0].clientWidth)
    })
  })
})
