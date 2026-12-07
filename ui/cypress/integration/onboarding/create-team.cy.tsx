import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import CreateTeam from '@/components/onboarding/CreateTeam'

describe('<CreateTeam />', () => {
  let props: any

  beforeEach(() => {
    props = {
      address: '0x1234567890abcdef',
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

  it('Should render the component', () => {
    cy.contains('Create a Team').should('exist')
  })

  it('Should complete team onboarding flow', () => {
    //TYPEFORM — teams start on the profile; the logo is optional
    cy.get('iframe').should('exist')
    cy.get('iframe').should('have.attr', 'src').should('include', 'typeform')
    cy.get('#team-next-button').click()

    //MINT — default image is used unless a logo is added
    cy.contains('Add your logo (optional)').should('exist')
    cy.get('#team-checkout-button').should('be.disabled')

    cy.get('input[type="checkbox"]').check()
    cy.get('input[type="checkbox"]').should('be.checked')

    cy.get('#team-checkout-button').should('not.be.disabled')
  })
})
