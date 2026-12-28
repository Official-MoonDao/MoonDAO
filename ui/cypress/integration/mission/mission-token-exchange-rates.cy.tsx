import MissionTokenExchangeRates from '@/components/mission/MissionTokenExchangeRates'

describe('MissionTokenExchangeRates', () => {
  const defaultProps = {
    tokenSymbol: 'MOON',
    // 1,000 tokens per ETH, half of them set aside for the team and MoonDAO.
    ruleset: [{ weight: BigInt('1000000000000000000000') }, { reservedPercent: 5000 }],
  }

  beforeEach(() => {
    cy.viewport(1000, 600)
    cy.mount(<MissionTokenExchangeRates {...defaultProps} />)
  })

  it('Renders with default props', () => {
    cy.get('#mission-token-exchange-rates').should('exist')
  })

  it('Displays correct exchange rates', () => {
    cy.get('#mission-token-exchange-rates').should('contain', '1 ETH = 500 $MOON')
  })

  it('Shows correct token symbol', () => {
    const customSymbol = 'TEST'
    cy.mount(
      <MissionTokenExchangeRates {...defaultProps} tokenSymbol={customSymbol} />
    )
    cy.get('#mission-token-exchange-rates').should('contain', customSymbol)
  })

  it('Shows nothing while the rate is unknown', () => {
    cy.mount(<MissionTokenExchangeRates {...defaultProps} ruleset={undefined} />)
    cy.get('#mission-token-exchange-rates').should('not.exist')
  })
})
