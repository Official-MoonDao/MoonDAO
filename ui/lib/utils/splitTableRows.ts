/**
 * Until 29 December 2026, importing a Google Doc wrote each table cell on its own lines:
 *
 *   | Description
 *
 *                          | Amount (USD)
 *
 *                          |
 *   | --- | --- |
 *   | Earth and Space Experience
 *
 *                          | $2500
 *   (Full price is $1500.)
 *
 *                          |
 *
 * A markdown row is one line, so such a table shows as loose text and code blocks, and its
 * amounts can't be read. Proposals and reports saved that way are still stored like this.
 * This puts each row back on one line. A row that is already on one line is left unchanged.
 *
 * Every row opens with a `|` at column 0 and every later cell is indented, so a row runs to
 * the last cell pipe before the next row or heading. Text after that pipe is prose, not part
 * of the table.
 *
 * `lineBreak` goes between the lines of one cell. `unreadable` holds the labels of rows that
 * never close. Those rows stay as they were.
 */
export function joinSplitTableRows(
  text: string,
  lineBreak = ' '
): { text: string; unreadable: string[] } {
  const lines = text.split('\n')
  const out: string[] = []
  const unreadable: string[] = []
  const tidy = (cell: string) =>
    cell
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .join(lineBreak)
  let fence = ''
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    // Code is shown as typed, pipes included.
    const mark = line.match(/^ {0,3}(```|~~~)/)?.[1]
    if (mark && (!fence || fence === mark)) fence = fence ? '' : mark

    const first = line.trim()
    const opensSplitRow = !fence && line.startsWith('|') && (first === '|' || !first.endsWith('|'))
    if (!opensSplitRow) {
      out.push(line)
      i++
      continue
    }

    let last = i
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].startsWith('|') || /^#{1,3}\s/.test(lines[j])) break
      const cell = lines[j].trim()
      if (cell.startsWith('|') || cell.endsWith('|')) last = j
    }

    const row = lines.slice(i, last + 1)
    // What stands before the first pipe and after the last one is not a cell.
    const cells = splitAtPipes(row.join('\n')).slice(1).map(tidy)
    const afterLastPipe = cells.pop()
    if (afterLastPipe) {
      unreadable.push(cells.find(Boolean) ?? afterLastPipe)
      out.push(...row)
    } else if (cells.length === 0) {
      out.push(...row)
    } else {
      out.push(`|${cells.map((cell) => (cell ? ` ${cell} ` : ' ')).join('|')}|`)
    }
    i = last + 1
  }
  return { text: out.join('\n'), unreadable }
}

/** `\|` is a pipe inside a cell, not the end of one. */
function splitAtPipes(row: string): string[] {
  const cells: string[] = []
  for (const part of row.split('|')) {
    const before = cells[cells.length - 1]
    if (before?.endsWith('\\')) cells[cells.length - 1] = `${before}|${part}`
    else cells.push(part)
  }
  return cells
}
