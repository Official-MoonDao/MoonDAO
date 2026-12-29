import React from 'react'
import RetroactiveRewards from '../../../components/tokens/RetroactiveRewards'
import TestnetProviders from '../../mock/TestnetProviders'

describe('<RetroactiveRewards />', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  // The rewards come from the test network, so there may be none to show.
  it('offers the rewards there are, and nothing when there are none', () => {
    cy.mount(
      <TestnetProviders>
        <RetroactiveRewards />
      </TestnetProviders>
    )

    cy.get('body').then(($body) => {
      if ($body.find('[data-testid="retroactive-rewards"]').length > 0) {
        cy.contains('h2', /^You have \d{1,3}(,\d{3})*\.\d{2} vMOONEY to claim$/).should('be.visible')
        cy.contains('Expect to sign 2 to 4 transactions').should('be.visible')
        cy.contains('button', 'Claim rewards').should('be.enabled')
      } else {
        cy.contains('vMOONEY to claim').should('not.exist')
        cy.contains('Claim rewards').should('not.exist')
      }
    })
  })
})
