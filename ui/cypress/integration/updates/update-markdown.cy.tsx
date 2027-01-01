import UpdateMarkdown from '@/components/updates/UpdateMarkdown'

describe('<UpdateMarkdown />', () => {
  beforeEach(() => {
    cy.mountNextRouter('/')
  })

  it('renders headings, paragraphs, and internal links', () => {
    cy.mount(
      <UpdateMarkdown
        body={`# Hello

A paragraph with a [docs link](/docs/About/The-Master-Plan) and a [updates link](/updates).
`}
      />
    )
    // The page's own title is the only h1, so a post's top headings start at h2.
    cy.get('h2').should('contain', 'Hello')
    cy.get('h1').should('not.exist')
    cy.contains('A paragraph with a').should('be.visible')
    cy.get('a').contains('docs link').should('have.attr', 'href', '/docs/About/The-Master-Plan')
    cy.get('a').contains('updates link').should('have.attr', 'href', '/updates')
  })

  it('scrolls a wide table by itself and shows a newsletter link as a button', () => {
    cy.viewport(390, 800)
    const wide = Array.from({ length: 12 }, (_, i) => `Column number ${i}`)
    cy.mount(
      <UpdateMarkdown
        body={`| ${wide.join(' | ')} |
|${wide.map(() => '---').join('|')}|
| ${wide.join(' | ')} |

<a href="https://luma.com/moondao" data-button="true">RSVP</a>
`}
      />
    )
    cy.get('[role="region"][aria-label="Table"]')
      .should('have.attr', 'tabindex', '0')
      .then(($table) => {
        expect($table[0].scrollWidth).to.be.greaterThan($table[0].clientWidth)
        expect($table[0].getBoundingClientRect().right).to.be.at.most(390)
      })
    cy.contains('a', 'RSVP')
      .should('have.attr', 'href', 'https://luma.com/moondao')
      .and('have.attr', 'target', '_blank')
  })
})
