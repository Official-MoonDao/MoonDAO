import ContentLayout from '@/components/layout/ContentLayout'
import StandardDetailCard from '@/components/layout/StandardDetailCard'

const LONG_NAME = 'BELLA.INTERSTELLAR'
const BIO =
  'Humanitarian captain turned founder of the Space Debris DAO, an ESA BIC space sustainability startup. Trained legislators, builds civic participation, and spreads the overview effect across domains.'

const viewports: Cypress.ViewportPreset[] = ['iphone-x', 'ipad-2', 'macbook-15']

function assertFitsBox(el: HTMLElement, label: string) {
  // Display glyphs can ink a few pixels past the em box.
  expect(el.scrollWidth, label).to.be.at.most(el.clientWidth + 8)
}

beforeEach(() => {
  cy.mountNextRouter('/')
})

describe('<ContentLayout /> compact profile', () => {
  it('does not use a 350px min-width spacer', () => {
    cy.viewport('iphone-x')
    cy.mount(
      <div className="w-full max-w-[100vw] overflow-x-hidden px-4">
        <ContentLayout mode="compact" branded={false} isProfile description={<h1>{LONG_NAME}</h1>} />
      </div>
    )
    cy.get('#image').should('not.exist')
    cy.get('#title-wrapper').should('have.class', 'min-w-0')
  })
})

describe('<StandardDetailCard /> profile listings', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  viewports.forEach((viewport) => {
    it(`wraps long display titles on ${viewport}`, () => {
      cy.viewport(viewport)
      cy.mount(
        <div className="w-full max-w-[100vw] px-4">
          <StandardDetailCard title={LONG_NAME} paragraph={BIO} />
        </div>
      )

      cy.contains('h3', LONG_NAME).should(($el) => {
        assertFitsBox($el[0] as HTMLElement, 'listing title does not overflow')
      })
    })
  })
})
