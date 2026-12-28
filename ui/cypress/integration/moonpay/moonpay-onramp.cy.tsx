import TestnetProviders from '@/cypress/mock/TestnetProviders'
import { mockModule, settlePrivyButton } from '@/cypress/mock/mockModule'
import { arbitrum } from '@/lib/rpc/chains'
import type { MoonPayOnramp as MoonPayOnrampComponent } from '@/components/moonpay/MoonPayOnramp'
import '../../../styles/globals.css'

const privy = { fund: async (..._args: unknown[]): Promise<unknown> => undefined }
mockModule(require.resolve('@/lib/privy/hooks/useMoonPay'), {
  useMoonPay:
    () =>
    (...args: unknown[]) =>
      privy.fund(...args),
})
const widget = { enabled: true }
mockModule(require.resolve('@/lib/moonpay/widget'), {
  canUseMoonPayWidget: () => widget.enabled,
})
const MoonPayOnramp: typeof MoonPayOnrampComponent =
  require('@/components/moonpay/MoonPayOnramp').MoonPayOnramp

const ADDRESS = '0x1234567890123456789012345678901234567890'

function mountMoonPay(props: Partial<React.ComponentProps<typeof MoonPayOnramp>> = {}) {
  cy.mount(
    <TestnetProviders>
      <MoonPayOnramp
        address={ADDRESS}
        selectedChain={arbitrum}
        ethAmount={0.02}
        ethPriceUsd={3000}
        country="US"
        checkBalanceSufficient={() => Promise.resolve(false)}
        {...props}
      />
    </TestnetProviders>
  )
  settlePrivyButton()
}

const submit = () => cy.get('[data-testid="moonpay-onramp-submit-button"]')

describe('<MoonPayOnramp />', () => {
  let fund: any

  beforeEach(() => {
    window.localStorage.clear()
    widget.enabled = true
    cy.mountNextRouter('/')
    fund = cy.stub().as('fund')
    fund.resolves({ status: 'submitted' })
    privy.fund = fund
    cy.intercept('POST', '/api/moonpay/widget-url', { url: 'about:blank' }).as('widgetUrl')
  })

  it('asks for the checkout link before the click and reuses it', () => {
    mountMoonPay()
    submit().should('be.enabled').trigger('pointerover')
    cy.wait('@widgetUrl')
    submit().click()
    cy.get('iframe[title="MoonPay"]').should('have.attr', 'src', 'about:blank')
    cy.get('@widgetUrl.all').should('have.length', 1)
  })

  it('opens the KYC checkout, with no Express link or promise, while Express is off', () => {
    widget.enabled = false
    cy.intercept('GET', '/api/coinbase/eth-price', { price: 3000 })
    mountMoonPay()
    cy.contains('You may be asked for ID').should('exist')
    cy.contains('No SSN').should('not.exist')
    submit().should('be.enabled').trigger('pointerover').click()
    cy.get('@fund')
      .should('have.been.calledOnce')
      .its('firstCall.args')
      .should((args: any) => {
        expect(args[0]).to.be.greaterThan(60)
        expect(args.slice(1)).to.deep.equal([arbitrum.id, ADDRESS, 'ETH', 'US'])
      })
    cy.get('iframe[title="MoonPay"]').should('not.exist')
    cy.get('@widgetUrl.all').should('have.length', 0)
    cy.get('[data-testid="onramp-status"]').should('contain', 'Waiting for your payment')
  })

  it('goes pending in the same frame as the click', () => {
    mountMoonPay({ onBeforeOpen: () => new Promise<void>(() => {}) })
    submit()
      .should('be.enabled')
      .then(($button) => {
        $button[0].click()
        expect($button[0]).to.have.property('disabled', true)
        expect($button[0].innerText).to.contain('Opening payment')
      })
  })

  it('says closing is safe after checkout, and lets the buyer go back', () => {
    mountMoonPay()
    submit().click()
    cy.get('iframe[title="MoonPay"]').should('exist')
    cy.get('[data-testid="moonpay-widget-close"]').click()
    cy.get('[data-testid="onramp-status"]').should('contain', 'You can close this page')
    cy.contains('button', 'I haven’t paid yet').click()
    submit().should('be.enabled').and('contain', 'Continue to payment')
  })

  it('uses the other checkout when MoonPay can’t serve the purchase', () => {
    cy.intercept('POST', '/api/moonpay/widget-url', {
      statusCode: 503,
      body: { error: 'MoonPay is not configured' },
    })
    mountMoonPay()
    submit().click()
    cy.get('@fund').should('have.been.calledOnce')
    cy.contains('MoonPay is not configured').should('not.exist')
  })

  it('shows a plain message when checkout fails', () => {
    fund.rejects(new Error('INVALID_ARGUMENT: quote_id'))
    cy.intercept('POST', '/api/moonpay/widget-url', { statusCode: 500, body: {} })
    mountMoonPay()
    submit().click()
    cy.get('[data-testid="onramp-error"]')
      .should('contain', 'You haven’t been charged')
      .and('not.contain', 'INVALID_ARGUMENT')
    submit().should('be.enabled').and('contain', 'Try again')
  })
})
