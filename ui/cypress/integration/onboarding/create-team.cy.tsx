import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import CreateTeam from '@/components/onboarding/CreateTeam'

describe('<CreateTeam />', () => {
  let props: any

  beforeEach(() => {
    props = {
      selectedChain: CYPRESS_CHAIN_V5,
      setSelectedTier: cy.stub(),
    }
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <CreateTeam {...props} />
      </TestnetProviders>
    )
  })

  it('Should render the native Team profile step with no Typeform iframe', () => {
    cy.contains('Create a Team').should('exist')
    cy.contains('Open to any team').should('exist')
    cy.get('iframe').should('not.exist')
    cy.get('#team-name-input').should('exist')
    cy.get('#team-email-input').should('exist')
  })

  it('Should complete team onboarding flow to checkout', () => {
    cy.get('#team-name-input').type('Lunar Robotics Lab')
    cy.get('#team-email-input').type('team@lunarrobotics.space')
    cy.get('#team-next-button').click()

    // Checkout uses the default MoonDAO Team Flag; logo is customized on welcome screen
    cy.contains('Review & Checkout').should('exist')
    cy.contains('Open to any team').should('exist')
    cy.get('#team-checkout-button').should('be.disabled')

    cy.get('input[type="checkbox"]').check()
    cy.get('input[type="checkbox"]').should('be.checked')

    cy.get('#team-checkout-button').should('not.be.disabled')
  })
})
