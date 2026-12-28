import TownHallSummaryCard from '../../../components/townhall/TownHallSummaryCard'

const summary = {
  id: '1',
  title: 'R&D and the budget',
  content:
    '<!-- TOWNHALL_VIDEO_ID:x --><h1>Town Hall Summary</h1><h2>R&amp;D and the budget</h2><p>First point.</p><p>Second point.</p>',
  publishedAt: '2024-01-15T00:00:00Z',
  createdAt: '2024-01-15T00:00:00Z',
}
const withVideo = { ...summary, videoId: 'dQw4w9WgXcQ' }

describe('<TownHallSummaryCard />', () => {
  it('starts closed, with the title, its own date and a preview', () => {
    cy.mount(<TownHallSummaryCard summary={withVideo} />)
    cy.contains('button', summary.title).should('have.attr', 'aria-expanded', 'false')
    cy.contains('time', 'January 15, 2024')
    cy.contains('First point. Second point.')
    cy.get('iframe').should('not.exist')
  })

  it('opens and closes from the title', () => {
    cy.mount(<TownHallSummaryCard summary={withVideo} />)
    cy.contains('button', summary.title).click()
    cy.get('iframe[src*="youtube.com/embed/dQw4w9WgXcQ"]').should('exist')
    cy.contains('p', /^First point\.$/)
    cy.contains('button', summary.title).click()
    cy.get('iframe').should('not.exist')
  })

  it('shows the title once when open, and no video without an id', () => {
    cy.mount(<TownHallSummaryCard summary={summary} isFeatured />)
    cy.get('h2').should('not.exist')
    cy.get('iframe').should('not.exist')
  })

  it('leaves out a date it cannot read', () => {
    cy.mount(<TownHallSummaryCard summary={{ ...summary, publishedAt: '' }} />)
    cy.get('time').should('not.exist')
    cy.contains('Invalid Date').should('not.exist')
  })
})
