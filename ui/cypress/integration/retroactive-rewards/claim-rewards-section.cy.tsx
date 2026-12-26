import React from 'react'
import ClaimRewardsSection from '../../../components/home/ClaimRewardsSection'
import TestnetProviders from '../../mock/TestnetProviders'

describe('<ClaimRewardsSection />', () => {
  it('renders nothing when there are no rewards to claim', () => {
    cy.mount(
      <TestnetProviders>
        <div data-testid="wrapper">
          <ClaimRewardsSection />
        </div>
      </TestnetProviders>
    )

    cy.get('[data-testid="wrapper"]').should('exist').and('be.empty')
  })
})
