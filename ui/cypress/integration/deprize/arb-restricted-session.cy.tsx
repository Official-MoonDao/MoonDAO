import { DEPRIZE_RESTRICTED_NOTICE } from '@/lib/deprize/constants'
import PrizePoolSlot from '@/components/deprize/detail/PrizePoolSlot'
import TradeTicket from '@/components/deprize/detail/TradeTicket'

const NOTICE =
  'Not available to U.S. persons or anyone located in the United States or another restricted jurisdiction.'
const ARBITRUM = { id: 42161 } as any
const ARB_PRIZE_ID = 2

function mountTicket(restricted: boolean, onPredict = () => undefined) {
  cy.mount(
    <TradeTicket
      title="DePrize #2 — First Tracks"
      labels={['Team A', 'Team B']}
      colors={['#111111', '#222222']}
      probabilities={[60, 40]}
      order={[0, 1]}
      resolved={false}
      bettingAllowed
      restricted={restricted}
      amountEth="0.01"
      onAmountChange={() => undefined}
      onPredict={onPredict}
    />
  )
}

function mountPool(restricted: boolean) {
  cy.mount(
    <PrizePoolSlot
      deprizeId={ARB_PRIZE_ID}
      jbProjectId={1}
      chain={ARBITRUM}
      restricted={restricted}
    />
  )
}

describe('arb prize 2 in a restricted session (component)', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/**', { body: {} })
    cy.intercept('GET', '/api/mission/contribute-props*', { statusCode: 500, body: {} }).as(
      'contributeProps'
    )
  })

  it('uses the exact required notice text', () => {
    expect(DEPRIZE_RESTRICTED_NOTICE).to.equal(NOTICE)
  })

  it('removes the ETH amount form, shows the notice, and keeps Predict enabled', () => {
    const onPredict = cy.stub().as('onPredict')
    mountTicket(true, onPredict)
    cy.get('[data-testid="deprize-ticket-restricted"]').should('have.text', NOTICE)
    cy.get('#deprize-ticket-amount').should('not.exist')
    cy.contains('button', '+0.001').should('not.exist')
    cy.contains('button', /^Predict$/)
      .should('be.enabled')
      .click()
    cy.get('@onPredict').should('have.been.calledOnceWith', 0)
  })

  it('offers the ETH amount form when the session is not restricted', () => {
    mountTicket(false)
    cy.get('#deprize-ticket-amount').should('exist')
    cy.get('[data-testid="deprize-ticket-restricted"]').should('not.exist')
  })

  it('disables Fund the prize, shows the notice, and never opens the contribution window', () => {
    mountPool(true)
    cy.get('[data-testid="deprize-fund-restricted"]').should('have.text', NOTICE)
    cy.contains('button', 'Fund the prize').should('be.disabled')
    cy.contains('button', 'Fund the prize').click({ force: true })
    cy.get('#deprize-fund').should('not.exist')
    cy.get('@contributeProps.all').should('have.length', 0)
  })

  it('opens the contribution window when the session is not restricted', () => {
    mountPool(false)
    cy.get('[data-testid="deprize-fund-restricted"]').should('not.exist')
    cy.get('#deprize-fund').should('not.exist')
    cy.contains('button', 'Fund the prize').should('be.enabled').click()
    cy.get('#deprize-fund').should('exist')
    cy.get('@contributeProps.all').should('have.length.at.least', 1)
  })
})
