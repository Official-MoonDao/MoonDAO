import LaunchpadFAQ from '@/components/launchpad/LaunchpadFAQ'

describe('<LaunchpadFAQ />', () => {
  it('opens an answer', () => {
    cy.mount(<LaunchpadFAQ />)

    cy.contains('h2', 'Questions').should('be.visible')
    cy.get('details[open]').should('not.exist')
    cy.contains('summary', 'Can contributors withdraw their funds').click()
    cy.get('details[open]')
      .should('have.length', 1)
      .contains('Do not assume you can withdraw a contribution')
      .should('be.visible')
  })
})
