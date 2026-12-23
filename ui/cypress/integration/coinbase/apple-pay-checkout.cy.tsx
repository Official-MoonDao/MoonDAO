import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { mockModule, settlePrivyButton } from '@/cypress/mock/mockModule'
import { arbitrum } from '@/lib/rpc/chains'
import type { CBHeadlessOnramp as CBHeadlessOnrampComponent } from '@/components/coinbase/CBHeadlessOnramp'
import '../../../styles/globals.css'

const verification = {
  phoneNumber: '+15551234567',
  phoneVerifiedAt: new Date().toISOString(),
  email: 'guest@example.com',
  phoneVerificationStale: false,
  linkedPhoneNumber: '+15551234567',
  hasPhone: true,
  hasEmail: true,
  isReady: true,
}
let pendingDetails: Partial<typeof verification> = {}
mockModule(require.resolve('@/lib/coinbase/useOnrampVerification'), {
  __esModule: true,
  default: () => ({ ...verification, ...pendingDetails }),
})
const CBHeadlessOnramp: typeof CBHeadlessOnrampComponent =
  require('@/components/coinbase/CBHeadlessOnramp').CBHeadlessOnramp

const ADDRESS = '0x1234567890123456789012345678901234567890'
const PAYMENT_LINK = 'https://pay.coinbase.com/v2/api-onramp/apple-pay'

function mountHeadless(props: Partial<React.ComponentProps<typeof CBHeadlessOnramp>> = {}) {
  cy.mount(
    <TestnetProviders>
      <CBHeadlessOnramp
        address={ADDRESS}
        selectedChain={arbitrum}
        ethAmount={0.02}
        onUnsupported={cy.stub().as('onUnsupported')}
        {...props}
      />
    </TestnetProviders>
  )
  settlePrivyButton()
}

function coinbaseEvent(eventName: string, data: Record<string, unknown> = {}) {
  cy.window().then((win) => {
    win.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://pay.coinbase.com',
        data: JSON.stringify({ eventName, data }),
      })
    )
  })
}

const submit = () => cy.get('[data-testid="cbheadless-submit-button"]')

describe('Coinbase Apple Pay checkout', () => {
  beforeEach(() => {
    pendingDetails = {}
    cy.mountNextRouter('/')
    cy.intercept('GET', '/api/coinbase/eth-price', { price: 3000 })
    cy.intercept('POST', '/api/coinbase/buy-quote', {
      quote: { payment_subtotal: { value: '60' }, payment_total: { value: '63.10' } },
    })
    cy.intercept('GET', `${PAYMENT_LINK}*`, { headers: { 'content-type': 'text/html' }, body: '' })
    cy.intercept('POST', '/api/coinbase/create-onramp-order', {
      paymentLink: { url: PAYMENT_LINK },
      order: { orderId: 'order', paymentTotal: '63.10' },
    }).as('createOrder')
  })

  it('states the terms beside the button instead of asking for a tick', () => {
    mountHeadless()
    cy.get('[data-testid="onramp-amount"]').should('have.text', '$63.10')
    cy.get('input[type="checkbox"]').should('not.exist')
    cy.get('[data-testid="cbheadless-terms"]')
      .should('be.visible')
      .and('contain', 'By continuing, you agree to Coinbase’s')
      .find('a')
      .should('have.length', 3)
    submit()
      .should('be.enabled')
      .then(($button) => {
        $button[0].click()
        expect($button[0]).to.have.property('disabled', true)
        expect($button[0].innerText).to.contain('Getting Apple Pay ready')
      })
    cy.wait('@createOrder').its('request.body.agreementAcceptedAt').should('be.a', 'string')
    cy.get('iframe[title="Coinbase payment"]').should('have.attr', 'src', PAYMENT_LINK)
  })

  it('asks for the email once the phone is confirmed, then for payment', () => {
    pendingDetails = { hasEmail: false, isReady: false }
    mountHeadless()
    cy.contains('Phone confirmed: +15551234567').should('be.visible')
    cy.get('[data-testid="onramp-email-input"]').should('be.visible').type('guest@example.com')
    cy.get('[data-testid="onramp-email-input"]').should('have.value', 'guest@example.com')
    submit().should('not.exist')
  })

  it('shows a declined card in plain words and keeps the payment button', () => {
    mountHeadless()
    submit().click()
    cy.get('iframe[title="Coinbase payment"]').should('exist')
    coinbaseEvent('onramp_api.commit_error', {
      errorCode: 'ERROR_CODE_GUEST_CARD_SOFT_DECLINED',
      errorMessage: 'raw: do_not_honor',
    })
    cy.get('[data-testid="onramp-error"]')
      .should('contain', 'Your bank declined this card')
      .and('not.contain', 'do_not_honor')
    cy.get('iframe[title="Coinbase payment"]').should('be.visible')
  })

  it('carries on by itself, once, after the payment goes through', () => {
    const onSuccess = cy.stub().as('onSuccess')
    mountHeadless({ onSuccess })
    submit().click()
    cy.get('iframe[title="Coinbase payment"]').should('exist')
    coinbaseEvent('onramp_api.commit_success')
    cy.get('[data-testid="onramp-status"]').should('contain', 'Finishing up')
    coinbaseEvent('onramp_api.polling_success')
    cy.get('[data-testid="onramp-status"]').should('contain', 'Payment received. Finishing up.')
    cy.contains('button', 'Continue').click()
    // Longer than the automatic delay, to catch a second call.
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(2000)
    cy.get('@onSuccess').should('have.been.calledOnce')
  })

  it('continues without a click', () => {
    const onSuccess = cy.stub().as('onSuccess')
    mountHeadless({ onSuccess })
    submit().click()
    cy.get('iframe[title="Coinbase payment"]').should('exist')
    coinbaseEvent('onramp_api.polling_success')
    cy.get('@onSuccess').should('have.been.calledOnce')
  })

  it('explains a refused order and offers another try', () => {
    cy.intercept('POST', '/api/coinbase/create-onramp-order', {
      statusCode: 400,
      body: {
        error: 'cdp: guest_transaction_limit exceeded',
        errorType: 'guest_transaction_limit',
      },
    })
    mountHeadless()
    submit().click()
    cy.get('[data-testid="onramp-error"]')
      .should('contain', 'weekly Apple Pay limit')
      .and('not.contain', 'cdp:')
    submit().should('be.enabled').and('contain', 'Try again')
  })

  it('tells the parent when Apple Pay isn’t set up', () => {
    mountHeadless()
    submit().click()
    cy.get('iframe[title="Coinbase payment"]').should('exist')
    coinbaseEvent('onramp_api.load_error', { errorCode: 'ERROR_CODE_GUEST_APPLE_PAY_NOT_SETUP' })
    cy.get('@onUnsupported').should('have.been.calledWith', 'unavailable')
  })
})
