import { expect } from 'chai'
import { joinSplitTableRows } from '../lib/utils/splitTableRows'

const INDENT = ' '.repeat(25)

// The team and budget tables of MDP-1001 as they are stored, cells on their own lines.
const STORED = [
  '# Team (Table A)',
  '',
  '| Project Lead: Dr. Mark Wagner',
  '',
  `${INDENT}| @markdwanger`,
  '',
  `${INDENT}|`,
  '| --- | --- |',
  '| Initial Team',
  '',
  `${INDENT}| Dr. Kirby Runyon, Planetary Scientist`,
  'Co-host of The Earth and Space Experience',
  '[https://planex.space](https://planex.space/)',
  '',
  `${INDENT}|`,
  '| Multi-sig signers*',
  '',
  `${INDENT}|`,
  '',
  '',
  `${INDENT}|`,
  '',
  '# Budget (Table C)',
  '',
  `|${INDENT}Description`,
  '',
  `${INDENT}|${INDENT}Amount (USD)`,
  '',
  `${INDENT}|${INDENT}Justification`,
  '',
  `${INDENT}|`,
  '| --- | --- | --- |',
  `|${INDENT}Earth and Space Experience                 |        $2500`,
  '',
  `${INDENT}|${INDENT}Two tickets at $1250 each.`,
  '',
  '(Full price is $1500.)',
  '',
  `${INDENT}|`,
  '',
  'Transactions (Table D)',
].join('\n')

describe('tables stored with their cells on separate lines', () => {
  it('puts each row back on one line', () => {
    expect(joinSplitTableRows(STORED, '<br>')).to.deep.equal({
      unreadable: [],
      text: [
        '# Team (Table A)',
        '',
        '| Project Lead: Dr. Mark Wagner | @markdwanger |',
        '| --- | --- |',
        '| Initial Team | Dr. Kirby Runyon, Planetary Scientist<br>Co-host of The Earth and Space Experience<br>[https://planex.space](https://planex.space/) |',
        '| Multi-sig signers* | |',
        '',
        '# Budget (Table C)',
        '',
        '| Description | Amount (USD) | Justification |',
        '| --- | --- | --- |',
        '| Earth and Space Experience | $2500 | Two tickets at $1250 each.<br>(Full price is $1500.) |',
        '',
        'Transactions (Table D)',
      ].join('\n'),
    })
  })

  it('joins the lines of a cell with a space unless told otherwise', () => {
    const { text } = joinSplitTableRows(STORED)
    expect(text).to.contain('| Two tickets at $1250 each. (Full price is $1500.) |')
    expect(text).not.to.contain('<br>')
  })

  it('leaves text without such a table exactly as it was', () => {
    for (const text of [
      '',
      'One | two\n\n    | indented |',
      '# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nAfter |',
      // No closing pipes is still a table.
      '| a | b\n| - | -\n| 1 | 2',
      '|\n\nA line with one pipe above it.',
      'Shown as typed:\n\n```\n| Total\n\n     | $5 |\n```\n',
      '~~~\n| Total\n```\n     | $5 |\n~~~',
    ]) {
      expect(joinSplitTableRows(text, '<br>').text).to.equal(text)
    }
  })

  it('reports a row that never closes and leaves it alone', () => {
    const text = ['| Total', '', `${INDENT}| $2,500`, '', 'Thanks', '', '| a | b |'].join('\n')
    expect(joinSplitTableRows(text, '<br>')).to.deep.equal({ text, unreadable: ['Total'] })
  })

  it('stops at the last cell, so the text below the table stays below it', () => {
    const text = ['| Total', '', `${INDENT}| $2,500`, `${INDENT}|`, '', '    Paid in USDC.'].join(
      '\n'
    )
    expect(joinSplitTableRows(text).text).to.equal('| Total | $2,500 |\n\n    Paid in USDC.')
  })

  it('keeps a pipe that is part of a cell', () => {
    const text = ['| Either \\| or', '', `${INDENT}| $5`, `${INDENT}|`].join('\n')
    expect(joinSplitTableRows(text).text).to.equal('| Either \\| or | $5 |')
  })
})
