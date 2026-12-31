import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { CYPRESS_CHAIN_V5 } from '@/cypress/mock/config'
import * as NextRouter from 'next/router'
import { ComponentProps, useReducer } from 'react'
import { getChainSlug } from '@/lib/thirdweb/chain'
import CreateCitizen from '@/components/onboarding/CreateCitizen'

// The real router draws the page again when the URL changes. The stub can't, so
// this does it.
let redraw = () => {}
function Flow(props: ComponentProps<typeof CreateCitizen>) {
  const [, again] = useReducer((count: number) => count + 1, 0)
  redraw = again
  return <CreateCitizen {...props} />
}

describe('<CreateCitizen />', () => {
  const mockAddress = '0x1234567890123456789012345678901234567890'
  const referralToken = `ref-0x${'ab'.repeat(20)}`
  const cacheKey = `CreateCitizenCacheV1_${mockAddress.toLowerCase()}`

  // Saved progress waits for the router, which the shared mock never marks ready.
  const setRouterQuery = (query: Record<string, string>) =>
    cy.then(() => {
      ;(NextRouter.useRouter as any).returns({
        pathname: '/citizen',
        query,
        isReady: true,
        push: cy.stub().resolves(),
        replace: cy.stub().resolves(),
        prefetch: cy.stub().resolves(),
      })
      redraw()
    })

  const mountFlow = (props = {}, query = {}) => {
    cy.mountNextRouter('/citizen')
    setRouterQuery(query)
    cy.mount(
      <TestnetProviders>
        <Flow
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
    cy.get('[data-testid="checkout-benefits"] li').should('have.length', 3)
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
    cy.get('#onboarding-email-input').clear()
    cy.get('#onboarding-email-input').type('not-an-email')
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

  it('shows the ETH price, and no dollar figure, without a live quote', () => {
    cy.intercept('GET', '**/eth-price', { statusCode: 503, body: {} })
    signInAsMock()
    mountFlow({ priceUsd: null })
    cy.contains('0.036 ETH').should('be.visible')
    cy.contains(/\$\d|null|NaN/).should('not.exist')
  })

  it('says what is missing instead of disabling the button', () => {
    signInAsMock()
    mountFlow()
    cy.get('#citizen-checkout-button', { timeout: 15000 }).click()
    cy.contains('Add your name to continue.').should('be.visible')
    cy.get('#citizen-name-input').should('be.focused')
    cy.get('#citizen-name-input').type('Ada Lovelace')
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

  it('names the free month and who gave it before asking anyone to sign in', () => {
    cy.intercept('GET', '/api/citizen/referral/**', { id: '42', name: 'Ryan', image: '' })
    mountFlow({ inviteToken: referralToken })
    cy.contains('Free for 30 days').should('be.visible')
    cy.contains('Ryan is giving you a free month').should('be.visible')
    cy.get('#onboarding-google-button').should('be.visible')
    cy.contains('About $').should('not.exist')
  })

  const stubInvite = (data: Record<string, unknown>) => {
    cy.intercept('GET', '/api/citizen/referral/**', { id: '42', name: 'Ryan', image: '' })
    cy.intercept('GET', '/api/mission/freeMint*', {
      success: true,
      data: { eligible: true, sponsored: true, ...data },
    })
  }

  it('offers the free month once signed in', () => {
    stubInvite({ trialDays: 30, trialOperator: mockAddress })
    signInAsMock('Ada Lovelace')
    mountFlow({ inviteToken: referralToken })
    cy.contains('#citizen-checkout-button', 'Claim your free month', { timeout: 15000 }).should(
      'not.be.disabled'
    )
    cy.contains('Citizenship trial, 30 days').should('be.visible')
    cy.contains('You pay once').should('not.exist')
  })

  it('never offers to pay again while an earlier payment is unsettled', () => {
    signInAsMock('Ada Lovelace')
    cy.window().then((win) => {
      win.localStorage.setItem(
        'CreateCitizen_unresolvedCheckoutPayment',
        JSON.stringify({
          kind: 'tx_submitted_unverified',
          mode: 'direct',
          address: mockAddress,
          txHash: `0x${'12'.repeat(32)}`,
          chainId: CYPRESS_CHAIN_V5.id,
          chainName: 'Sepolia',
          submittedAt: Date.now(),
        })
      )
    })
    mountFlow()
    cy.contains('Confirming your payment', { timeout: 15000 }).should('be.visible')
    cy.contains('You already paid.').should('be.visible')
    cy.get('#citizen-checkout-button').should('not.exist')
  })

  describe('back from Apple Pay, before the money lands', () => {
    const comeBack = () => {
      cy.intercept('POST', '/api/coinbase/verify-onramp-jwt', {
        valid: true,
        payload: {
          address: mockAddress,
          chainSlug: getChainSlug(CYPRESS_CHAIN_V5),
          context: 'citizen',
          timestamp: Date.now(),
        },
      }).as('verify')
      cy.window().then((win) => {
        ;(win as any).__CYPRESS_MOCK_ADDRESS__ = mockAddress
        win.localStorage.setItem('onrampJWT', 'paid')
        win.localStorage.setItem(
          cacheKey,
          JSON.stringify({
            stage: 2,
            formData: {
              citizenData: { name: 'Ada Lovelace', email: 'ada@example.com' },
              agreedToCondition: true,
              selectedChainSlug: getChainSlug(CYPRESS_CHAIN_V5),
            },
            timestamp: Date.now(),
          })
        )
      })
      mountFlow({}, { onrampSuccess: 'true' })
      cy.wait('@verify', { timeout: 15000 })
    }

    it('says it is waiting and does not offer to pay twice', () => {
      comeBack()
      cy.contains('#citizen-checkout-button', 'Waiting for your funds', { timeout: 15000 })
        .should('be.visible')
        .and('have.attr', 'aria-busy', 'true')
      cy.contains('Continue to payment').should('not.exist')
    })

    it('explains it when the wait ends and the money is not there', () => {
      comeBack()
      cy.contains('#citizen-checkout-button', 'Waiting for your funds', { timeout: 15000 })
      // The wait ends by dropping `onrampSuccess` from the URL.
      setRouterQuery({})
      cy.contains('[data-testid="onboarding-pay-error"]', 'Your funds have not arrived yet.', {
        timeout: 15000,
      }).should('be.visible')
      cy.get('#citizen-checkout-button').should('not.be.disabled')
    })
  })

  describe('with the profile kept off-chain', () => {
    it('asks both questions, starts them off, and offers no invite', () => {
      signInAsMock('Ada Lovelace')
      mountFlow({ isPrivate: true, inviteUnavailable: true })
      cy.get('#show-profile-switch', { timeout: 15000 }).should(
        'have.attr',
        'aria-checked',
        'false'
      )
      cy.get('#newsletter-opt-in').should('not.be.checked')
      cy.get('#private-signup-notice').should('contain', 'Under GDPR')
      cy.get('#free-signup-unavailable').should('contain', 'you pay the regular price')
      cy.get('#show-profile-switch').click()
      cy.contains('Anyone can see your name').should('be.visible')
    })

    it('sends nothing to the contact list or Kit when paying', () => {
      cy.intercept('POST', '/api/citizen/contact', cy.spy().as('contact'))
      cy.intercept('POST', '/api/convertkit/**', cy.spy().as('kit'))
      signInAsMock('Ada Lovelace')
      mountFlow({ isPrivate: true })
      cy.get('#citizen-name-input', { timeout: 15000 }).should('have.value', 'Ada Lovelace')
      cy.get('#citizen-checkout-button').click()
      cy.get('#citizen-checkout-button').should('have.attr', 'aria-busy', 'true')
      cy.window().its('localStorage.moondao_private_signup').should('equal', '1')
      // Without a wallet the wait ends in an error, long after anything would have been sent.
      cy.get('[data-testid="onboarding-pay-error"]', { timeout: 30000 }).should('be.visible')
      cy.get('@contact').should('not.have.been.called')
      cy.get('@kit').should('not.have.been.called')
    })
  })
})
