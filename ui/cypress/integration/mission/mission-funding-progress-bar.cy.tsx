import TestnetProviders from '@/cypress/mock/TestnetProviders'
import MissionFundingProgressBar from '@/components/mission/MissionFundingProgressBar'

describe('<MissionFundingProgressBar />', () => {
  const defaultProps = {
    fundingGoal: 1000000000000000000, // 1 ETH in wei
    volume: 0.2, // 0.2 ETH (in ETH units to match the component's calculation)
  }

  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  it('Should calculate and display correct progress percentage', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} />
      </TestnetProviders>
    )

    cy.get('[role="progressbar"]')
      .should('be.visible')
      .and('have.attr', 'aria-valuenow', '20')
      .children()
      .should('have.length', 1)
      .and(($fill) => {
        expect($fill[0].style.width).to.equal('20%')
      })

    // Check that the progress label is displayed
    cy.contains('20%').should('be.visible')
  })

  it('Should fill the bar and no more when a mission raises more than its goal', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} volume={2.5} />
      </TestnetProviders>
    )

    cy.get('[role="progressbar"]').should('have.attr', 'aria-valuenow', '100')
    cy.contains('100%').should('be.visible')
  })

  it('Should never round a first contribution down to nothing', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} volume={0.0025} />
      </TestnetProviders>
    )

    cy.contains('0.25%').should('be.visible')
  })

  it('Should render with valid props', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} />
      </TestnetProviders>
    )

    cy.get('[data-testid="funding-progress"]').should('exist')
  })

  it('Should render in compact mode when specified', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} compact={true} caption="4 days left" />
      </TestnetProviders>
    )

    cy.contains('20%').should('be.visible')
    cy.contains('4 days left').should('be.visible')
    cy.contains('of the goal').should('not.exist')
  })

  it('Should render in normal mode by default', () => {
    cy.mount(
      <TestnetProviders>
        <MissionFundingProgressBar {...defaultProps} />
      </TestnetProviders>
    )

    cy.contains('20% of the goal').should('be.visible')
  })
})
