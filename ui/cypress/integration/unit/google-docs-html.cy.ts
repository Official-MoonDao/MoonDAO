import { htmlToMarkdown } from '@/lib/google/htmlToMarkdown'
import { parseUsdBudgetFromBody } from '@/lib/proposals/extractUsdBudget'

describe('htmlToMarkdown ordered lists', () => {
  it('keeps Google Docs numbered-list item text', () => {
    const html = `
      <p><span>The term has four priorities:</span></p>
      <ol class="c9 lst-kix_fdpzm98qycgi-0 start" start="1">
        <li class="c3 c8 li-bullet-0"><span>Publicly launch </span><span class="c1">Moon Base Zero</span><span>, the to-scale lunar settlement simulation.</span></li>
        <li class="c3 c8 li-bullet-0"><span>Follow through on the </span><span class="c1">Overview Effect Flight</span><span>.</span></li>
        <li class="c3 c8 li-bullet-0"><span>Grow the </span><span class="c1">Space Acceleration Network</span><span>.</span></li>
        <li class="c3 c8 li-bullet-0"><span>Use current AI agents to </span><span class="c1">automate most recurring DAO operations</span><span>.</span></li>
      </ol>
    `

    const markdown = htmlToMarkdown(html)

    expect(markdown).to.include(
      '1. Publicly launch Moon Base Zero, the to-scale lunar settlement simulation.'
    )
    expect(markdown).to.include('2. Follow through on the Overview Effect Flight.')
    expect(markdown).to.include('3. Grow the Space Acceleration Network.')
    expect(markdown).to.include(
      '4. Use current AI agents to automate most recurring DAO operations.'
    )
    expect(markdown).to.not.match(/1\.\s+2\.\s+3\.\s+4\./)
  })

  it('honors the start attribute on a later ordered list', () => {
    const html = `<ol start="3"><li><span>Third lead</span></li><li><span>Fourth lead</span></li></ol>`
    const markdown = htmlToMarkdown(html)

    expect(markdown).to.include('3. Third lead')
    expect(markdown).to.include('4. Fourth lead')
  })

  it('decodes comparison and arrow entities used in budget tables', () => {
    const html = `<p>Total cash &ge; $18,000 and hours &le; 10. Fee is 2 &times; the base &rarr; treasury.</p>`
    const markdown = htmlToMarkdown(html)

    expect(markdown).to.include(
      'Total cash ≥ $18,000 and hours ≤ 10. Fee is 2 × the base → treasury.'
    )
  })

  it('still keeps unordered list text', () => {
    const html = `<ul><li><span class="c1">DePrize went from design to deployment.</span><span>&nbsp;The shared market stack is live.</span></li></ul>`
    const markdown = htmlToMarkdown(html)

    expect(markdown).to.include(
      '- DePrize went from design to deployment. The shared market stack is live.'
    )
  })
})

describe('htmlToMarkdown bullets', () => {
  it('keeps the text of an item that wraps it in a paragraph', () => {
    const markdown = htmlToMarkdown(`<ul>
      <li>
        <p><span>Rules that adapt.</span></p>
      </li>
      <li><p><span>Shared leadership.</span></p></li>
    </ul>`)

    expect(markdown).to.match(/^- Rules that adapt\.\n+\s*- Shared leadership\.$/)
  })
})

describe('htmlToMarkdown tables', () => {
  // Google Docs wraps every cell in paragraphs, and pasted tables bring their own spacing.
  const BUDGET = `
    <h1>Budget (Table C)</h1>
    <table>
      <tr><td><p>Description</p></td><td><p>Amount (USD)</p></td><td><p>Justification</p></td></tr>
      <tr>
        <td>
          <p><span>Two seats</span></p>
        </td>
        <td><p><span>$2,500</span></p></td>
        <td><p>$1,250 each.</p><p>&nbsp;</p><p>(Full price is $1,500.)<br>Paid once | up front</p></td>
      </tr>
      <tr><td>
        <p><span>Total</span></p>
        </td><td>
        <p><span>$2,500</span></p>
        </td><td></td></tr>
    </table>`

  it('keeps each row on one line, whatever its cells contain', () => {
    const markdown = htmlToMarkdown(BUDGET)
    const table = markdown.slice(markdown.indexOf('|'))

    expect(table.split('\n')).to.deep.equal([
      '| Description | Amount (USD) | Justification |',
      '| --- | --- | --- |',
      '| Two seats | $2,500 | $1,250 each. (Full price is $1,500.) Paid once \\| up front |',
      '| Total | $2,500 |  |',
    ])
  })

  it('leaves the amount being asked for where the vote can read it', () => {
    expect(parseUsdBudgetFromBody(htmlToMarkdown(BUDGET))).to.equal(2500)
  })
})

describe('htmlToMarkdown inline tags', () => {
  it('does not take a line break for bold, or a picture for italics', () => {
    expect(htmlToMarkdown('<p>One<br>two <b>three</b></p>')).to.equal('One\ntwo **three**')
    expect(htmlToMarkdown('<p><img src="a.png"> then <i>this</i></p>')).to.equal(
      '![](a.png) then *this*'
    )
  })
})
