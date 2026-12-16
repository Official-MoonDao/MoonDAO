import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import CreateCitizen from '@/components/onboarding/CreateCitizen'

describe('<CreateCitizen />', () => {
  const mockAddress = '0x1234567890abcdef'
  const cacheKey = `CreateCitizenCacheV1_${mockAddress.toLowerCase()}`
  let props: any

  beforeEach(() => {
    cy.clearLocalStorage()
    cy.window().then((win) => {
      win.sessionStorage.clear()
      win.localStorage.removeItem(cacheKey)
      win.localStorage.removeItem('CreateCitizenCacheV1')
      ;(win as any).__CYPRESS_MOCK_ADDRESS__ = mockAddress
    })

    props = {
      address: mockAddress,
      selectedChain: CYPRESS_CHAIN_V5,
      setSelectedTier: cy.stub(),
    }
    cy.mountNextRouter('/')
    cy.mount(
      <TestnetProviders>
        <CreateCitizen {...props} />
      </TestnetProviders>
    )
  })

  it('Should render the component', () => {
    cy.contains('Become a Citizen').should('exist')
  })

  it('Should complete citizen onboarding flow', () => {
    // PROFILE — citizens start on the native profile form; the photo is optional
    cy.contains('h2', 'Profile', { timeout: 10000 }).should('exist')
    cy.get('#citizen-name-input', { timeout: 10000 }).should('exist')
    cy.get('#citizen-email-input').should('exist')
    cy.get('iframe').should('not.exist')

    cy.get('body').then(($body) => {
      if ($body.find('#citizen-next-button').length > 0) {
        cy.get('#citizen-next-button', { timeout: 5000 })
          .should('exist')
          .then(() => {
            cy.get('#citizen-next-button').click()

            // MINT — default Citizen badge is used for zero-wait checkout;
            // portrait creation happens on the post-mint welcome screen.
            cy.contains('welcome screen after becoming a Citizen').should('exist')
            cy.get('#citizen-checkout-button', { timeout: 5000 }).should('be.disabled')

            cy.get('input[type="checkbox"]').first().check()
            cy.get('input[type="checkbox"]').first().should('be.checked')

            cy.get('#citizen-checkout-button').should('not.be.disabled')
          })
      } else {
        // If buttons don't exist (not in dev mode), verify the profile step renders
        cy.contains('You can create your portrait right after becoming a Citizen').should('exist')
      }
    })
  })
})
