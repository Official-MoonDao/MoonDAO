import MissionDescription from '@/components/mission/MissionDescription'

const render = (html: string) => {
  cy.mount(<MissionDescription className="body" html={html} />)
  return cy.get('.body').invoke('html')
}

describe('<MissionDescription />', () => {
  it('drops everything but plain formatting', () => {
    render(
      [
        '<iframe srcdoc="<b>x</b>"></iframe>',
        '<iframe src="https://example.org/embed/"></iframe>',
        '<iframe src="https://example.org/?https://www.youtube.com/embed/a"></iframe>',
        '<img src="x" onerror="1">',
        '<a href="javascript:1">link</a>',
        '<style>body{display:none}</style>',
        '<form action="https://example.org"><input name="a"></form>',
        '<b onclick="1" style="position:fixed">bold</b>',
      ].join('')
    ).should((html) => {
      expect(html).not.to.match(
        /<(iframe|style|form|script)|srcdoc|onerror|onclick|position:\s*fixed|javascript:/i
      )
      expect(html).to.contain('<b>bold</b>')
    })
  })

  it('keeps what the editor produces, videos included', () => {
    render(
      '<h2>Goal</h2><p>One<br><strong>two</strong></p>\n\n    <ul><li>three</li></ul>' +
        '<img src="https://example.org/a.png" alt="Rocket">' +
        '<iframe src="https://www.youtube.com/embed/abc?si=1" title="Talk" allowfullscreen></iframe>'
    ).should((html) => {
      expect(html).to.contain('<h2>Goal</h2><p>One<br><strong>two</strong></p>')
      expect(html).to.contain('<li>three</li>')
      expect(html).to.contain('alt="Rocket"')
      expect(html).to.match(/<iframe[^>]+src="https:\/\/www\.youtube\.com\/embed\/abc\?si=1"/)
    })
  })
})
