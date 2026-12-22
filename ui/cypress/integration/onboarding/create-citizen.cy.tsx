import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import CreateCitizen from '@/components/onboarding/CreateCitizen'

describe('<CreateCitizen />', () => {
  const mockAddress = '0x1234567890123456789012345678901234567890'
  const cacheKey = `CreateCitizenCacheV1_${mockAddress.toLowerCase()}`

  const mountFlow = (props = {}) => {
    cy.mountNextRouter('/citizen')
    cy.mount(
      <TestnetProviders>
        <CreateCitizen
          selectedChain={CYPRESS_CHAIN_V5}
          onClose={cy.stub().as('close')}
          priceUsd={126}
          priceEth={0.036}
          {...props}
        />
      </TestnetProviders>
    )
  }

  const signInAsMock = (cachedName?: string) =>
    cy.window().then((win) => {
      ;(win as any).__CYPRESS_MOCK_ADDRESS__ = mockAddress
      if (!cachedName) return
      win.localStorage.setItem(
        cacheKey,
        JSON.stringify({
          stage: 2,
          formData: { citizenData: { name: cachedName, email: 'ada@example.com' } },
          timestamp: Date.now(),
        })
      )
    })

  beforeEach(() => {
    cy.viewport(390, 844)
    cy.clearLocalStorage()
    cy.window().then((win) => {
      win.sessionStorage.clear()
      delete (win as any).__CYPRESS_MOCK_ADDRESS__
    })
  })

  it('starts with sign-in and asks for nothing else', () => {
    mountFlow()
    cy.contains('h1', 'Become a citizen of MoonDAO').should('be.visible')
    cy.get('#onboarding-google-button').should('be.visible')
    cy.get('#onboarding-email-input').should('be.visible')
    cy.get('#citizen-name-input').should('not.exist')
    cy.get('#citizen-checkout-button').should('not.exist')
  })

  it('catches a mistyped email before sending a code', () => {
    mountFlow()
    cy.get('#onboarding-email-input').type('ada@gmial.com')
    cy.contains('button', 'ada@gmail.com').click()
    cy.get('#onboarding-email-input').should('have.value', 'ada@gmail.com')
    cy.get('#onboarding-email-input').clear().type('not-an-email')
    cy.contains('button', 'Continue with email').click()
    cy.contains('Enter a valid email address.').should('be.visible')
  })

  it('shows the passport and the price on one screen, with no checkbox', () => {
    signInAsMock()
    mountFlow()
    cy.get('[data-testid="onboarding-passport-step"]', { timeout: 15000 }).should('be.visible')
    cy.get('#citizen-name-input').should('be.visible')
    cy.contains('Citizenship, 12 months').should('be.visible')
    cy.contains('You pay once. It never renews by itself.').should('be.visible')
    cy.get('input[type="checkbox"]').should('not.exist')
    cy.get('#citizen-checkout-button').should('not.be.disabled')

    cy.contains('button', 'Price details').click()
    cy.contains('Renew manually').should('be.visible')
  })

  it('says what is missing instead of disabling the button', () => {
    signInAsMock()
    mountFlow()
    cy.get('#citizen-checkout-button', { timeout: 15000 }).click()
    cy.contains('Add your name to continue.').should('be.visible')
    cy.get('#citizen-name-input').should('be.focused').type('Ada Lovelace')
    cy.contains('Add your name to continue.').should('not.exist')
    cy.contains('P<MOONDAO<<ADA<LOVELACE').should('exist')

    cy.get('#citizen-checkout-button').click()
    cy.contains('Enter a valid email address.').should('be.visible')
    cy.get('#citizen-email-input').should('be.focused')
  })

  it('brings back what was typed before a reload', () => {
    signInAsMock('Ada Lovelace')
    mountFlow()
    cy.get('#citizen-name-input', { timeout: 15000 }).should('have.value', 'Ada Lovelace')
  })

  it('answers the pay click at once and explains a failure on the page', () => {
    cy.intercept('POST', '/api/**', { statusCode: 500, body: {}, delay: 400 })
    signInAsMock('Ada Lovelace')
    mountFlow()
    cy.get('#citizen-name-input', { timeout: 15000 }).should('have.value', 'Ada Lovelace')
    cy.get('#citizen-checkout-button').click()
    cy.get('#citizen-checkout-button').should('have.attr', 'aria-busy', 'true')
    cy.get('[data-testid="onboarding-pay-error"]', { timeout: 15000 }).should('be.visible')
    cy.get('#citizen-checkout-button').should('not.be.disabled')
  })

  it('shows no price and takes no payment while an invite is checked', () => {
    cy.intercept('GET', '/api/mission/freeMint*', { delay: 60000, body: {} })
    signInAsMock('Ada Lovelace')
    mountFlow({ inviteToken: 'some-invite' })
    cy.contains('Checking your invite', { timeout: 15000 }).should('be.visible')
    cy.get('#citizen-checkout-button').should('be.disabled')
    cy.contains('$126').should('not.exist')
  })
})
