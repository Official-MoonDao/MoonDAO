import { unwrapGoogleRedirect } from '@/lib/utils/userMarkdown'
import MarkdownWithTOC from '@/components/nance/MarkdownWithTOC'

const render = (body: string) => {
  cy.mount(<MarkdownWithTOC body={body} />)
  return cy.get('article').invoke('html')
}

describe('proposal and job text', () => {
  it('drops everything but plain formatting', () => {
    render(
      [
        '<iframe srcdoc="<b>x</b>"></iframe>',
        '<style>body{display:none}</style>',
        '<form action="https://example.org"><input name="a"></form>',
        '<b onclick="1" style="position:fixed">bold</b>',
        '[link](javascript:1)',
        '<a href="javascript:1">raw link</a>',
        '<svg><a xlink:href="javascript:1">x</a></svg>',
        '![x](data:text/html;base64,AAAA)',
        '<img src="data:image/svg+xml;base64,AAAA">',
      ].join('\n\n')
    ).should((html) => {
      expect(html).not.to.match(
        /<(iframe|style|form|svg|script)|srcdoc|onclick|position:\s*fixed|javascript:|data:/i
      )
      expect(html).to.contain('<b>bold</b>')
    })
  })

  it('keeps line breaks, tables, heading anchors and pasted pictures', () => {
    render(
      '# Team\n\n|a|b|\n|-|-|\n|one<br>two|c|\n\n![photo](data:image/png;base64,AAAA)\n\n- [x] done'
    ).should((html) => {
      expect(html).to.contain('one<br>two')
      expect(html).to.contain('<table')
      expect(html).to.contain('id="team"')
      expect(html).to.contain('src="data:image/png;base64,AAAA"')
      expect(html).to.contain('type="checkbox"')
    })
  })

  it('sends links straight to their page', () => {
    const target = 'https://doi.org/10.6084/m9.figshare?a=1&b=2'
    const wrapped = `https://www.google.com/url?q=${encodeURIComponent(target)}&sa=D&usg=x`
    expect(unwrapGoogleRedirect(wrapped)).to.equal(target)
    for (const kept of [
      'https://www.google.com/search?q=moon',
      'https://www.google.com/url?q=javascript:1',
      'https://moondao.com/url?q=https://x.org',
      '#team',
    ]) {
      expect(unwrapGoogleRedirect(kept)).to.equal(kept)
    }
    render(`[paper](${wrapped})`)
    cy.contains('a', 'paper').should('have.attr', 'href', target)
  })

  it('leaves the main heading to the page', () => {
    render('# One\n\n## Two\n\n###### Six')
    cy.contains('h2', 'One')
    cy.contains('h3', 'Two')
    cy.contains('h6', 'Six')
    cy.get('h1').should('not.exist')
  })
})
