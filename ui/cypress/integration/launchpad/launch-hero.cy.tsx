import LaunchHero from '@/components/launchpad/LaunchHero'

describe('<LaunchHero />', () => {
  let defaultProps: any

  beforeEach(() => {
    defaultProps = {
      citizenHasAccess: true,
      onLaunchClick: cy.stub().as('onLaunchClick'),
    }
  })

  it('Renders hero section with image and heading', () => {
    cy.mount(<LaunchHero {...defaultProps} />)

    cy.contains('Launchpad').should('be.visible')
    cy.contains('Fund the future of space exploration').should('be.visible')
    cy.get('img[alt="MoonDAO Launchpad Hero"]').should('exist')
  })

  it('Shows launch button when citizenHasAccess is true', () => {
    cy.mount(<LaunchHero {...defaultProps} />)

    cy.contains('Launch Your Mission').should('be.visible')
  })

  it('Hides launch button when citizenHasAccess is false', () => {
    cy.mount(<LaunchHero {...defaultProps} citizenHasAccess={false} />)

    cy.contains('Launch Your Mission').should('not.exist')
    cy.contains('a', 'Join the network').should('have.attr', 'href', '/join')
  })

  it('Points visitors to the featured mission when there is one', () => {
    cy.mount(<LaunchHero {...defaultProps} citizenHasAccess={false} hasMission />)

    cy.contains('a', 'See the featured mission').should('have.attr', 'href', '#featured-mission')
  })

  it('Calls onLaunchClick when button is clicked', () => {
    cy.mount(<LaunchHero {...defaultProps} />)

    cy.contains('Launch Your Mission').click({ force: true })
    cy.get('@onLaunchClick').should('have.been.calledOnce')
  })
})
