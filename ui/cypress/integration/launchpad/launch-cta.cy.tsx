import LaunchCta from '@/components/launchpad/LaunchCta'

describe('<LaunchCta />', () => {
  it('starts a mission for someone who can launch one', () => {
    cy.mount(<LaunchCta citizenHasAccess onLaunchClick={cy.stub().as('onLaunchClick')} />)

    cy.contains('button', 'Launch your mission').click()
    cy.get('@onLaunchClick').should('have.been.calledOnce')
  })

  it('sends everyone else to join first', () => {
    cy.mount(<LaunchCta citizenHasAccess={false} onLaunchClick={cy.stub()} />)

    cy.contains('Launch your mission').should('not.exist')
    cy.contains('a', 'Join to launch a mission').should('have.attr', 'href', '/join')
  })
})
