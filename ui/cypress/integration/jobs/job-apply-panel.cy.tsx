import JobApplyPanel from '@/components/jobs/JobApplyPanel'

describe('<JobApplyPanel />', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  it('shows the apply link to citizens', () => {
    cy.mount(<JobApplyPanel canApply applyUrl="https://airtable.com/apply" />)

    cy.get('#job-apply-button')
      .should('be.visible')
      .and('have.attr', 'href', 'https://airtable.com/apply')
    cy.contains('Apply now').should('be.visible')
    cy.get('#job-apply-citizen-upsell').should('not.exist')
  })

  it('shows the citizenship teaser instead of how to apply', () => {
    cy.mount(<JobApplyPanel canApply={false} applyUrl="https://airtable.com/apply" />)

    cy.get('#job-apply-button').should('not.exist')
    cy.contains('https://airtable.com/apply').should('not.exist')
    cy.get('#job-apply-citizen-upsell').should('be.visible')
    cy.contains('Become a Citizen to apply').should('be.visible')
  })

  it('offers no way to apply once closed', () => {
    cy.mount(<JobApplyPanel canApply closed applyUrl="https://airtable.com/apply" />)

    cy.contains('Applications have closed.').should('be.visible')
    cy.get('#job-apply-button').should('not.exist')
  })

  it('prints instructions that are not a link, and says when they did not load', () => {
    cy.mount(<JobApplyPanel canApply applyUrl="Ask on Discord" />)
    cy.contains('Ask on Discord').should('be.visible')
    cy.get('a').should('not.exist')

    cy.mount(<JobApplyPanel canApply failed />)
    cy.contains("How to apply didn't load.").should('be.visible')
  })
})
