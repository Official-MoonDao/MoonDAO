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

  it('keeps YouTube and Vimeo videos, and no other embeds', () => {
    render(
      [
        '<iframe src="https://www.youtube.com/embed/abc" onload="1"></iframe>',
        '<iframe src="https://player.vimeo.com/video/1"></iframe>',
        '<iframe src="https://example.org/embed/"></iframe>',
        '<iframe src="https://example.org/?https://www.youtube.com/embed/a"></iframe>',
        '<u>under</u> <mark>marked</mark>',
      ].join('\n\n')
    ).should((html) => {
      expect(html.match(/<iframe/g)).to.have.length(2)
      expect(html).not.to.match(/example\.org|onload/)
      expect(html).to.contain('<u>under</u> <mark>marked</mark>')
    })
  })

  it('keeps footnotes and links inside the text working, without letting ids collide', () => {
    render(
      'Fact.[^1] See the [budget](#budget) and [team](#team).\n\n## Team\n\n<a id="budget"></a>Costs\n\n<b id="__NEXT_DATA__">x</b>\n\n[^1]: Source.'
    ).should((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const links = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
      expect(links.length).to.be.greaterThan(3)
      for (const link of links) {
        const id = decodeURIComponent(link.getAttribute('href')!.slice(1))
        expect(Boolean(doc.getElementById(id)), id).to.equal(true)
      }
      expect(Boolean(doc.getElementById('__NEXT_DATA__'))).to.equal(false)
    })
  })

  it('shows a table that was stored with its cells on separate lines', () => {
    const indent = ' '.repeat(25)
    render(
      [
        '# Team (Table A)',
        '',
        '| Project Lead: Dr. Mark Wagner',
        '',
        `${indent}| @markdwanger`,
        '',
        `${indent}|`,
        '| --- | --- |',
        '| Initial Team',
        '',
        `${indent}| Dr. Kirby Runyon, Planetary Scientist`,
        'Co-host of The Earth and Space Experience',
        '',
        `${indent}|`,
        '| Multi-sig signers*',
        '',
        `${indent}|`,
        '',
        '',
        `${indent}|`,
        '',
        'Text after the table.',
      ].join('\n')
    ).should((html) => {
      expect(html).not.to.match(/<pre|<code/)
      expect(html).to.contain('Scientist<br>Co-host')
    })
    cy.get('table').should('have.length', 1)
    cy.get('th').should('have.length', 2).last().should('have.text', '@markdwanger')
    cy.get('tbody tr').should('have.length', 2)
    cy.get('tbody tr').last().find('td').last().should('have.text', '')
    cy.contains('p', 'Text after the table.').should('not.contain.text', '|')
  })

  it('drops a heading with no words, and keeps one that is a picture', () => {
    render('#\n\n## <b> </b>\n\n# ![logo](data:image/png;base64,AAAA)\n\n# Team')
    cy.get('h2, h3, h4').should('have.length', 2)
    cy.get('h2 img').should('exist')
    cy.contains('h2', 'Team')
  })

  it('leaves the main heading to the page', () => {
    render('# One\n\n## Two\n\n###### Six')
    cy.contains('h2', 'One')
    cy.contains('h3', 'Two')
    cy.contains('h6', 'Six')
    cy.get('h1').should('not.exist')
  })
})
