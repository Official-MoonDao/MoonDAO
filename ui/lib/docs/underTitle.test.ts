import type { Root } from 'hast'
import assert from 'node:assert/strict'
import { underTitle } from './underTitle'

const page = (...headings: [string, string][]): Root => ({
  type: 'root',
  children: headings.map(([tagName, value]) => ({
    type: 'element',
    tagName,
    properties: {},
    children: [{ type: 'text', value }],
  })),
})
const tags = (root: Root) => root.children.map((node) => (node as { tagName: string }).tagName)

describe('docs headings under the page title', () => {
  it('drops a first heading that repeats the title', () => {
    const content = page(['h1', 'Roles'], ['h2', 'Senate'])
    assert.deepEqual(tags(underTitle(content, 'Roles')), ['h2'])
  })

  it('moves every heading down when the text uses h1 sections', () => {
    const content = page(['h1', 'First'], ['h2', 'Detail'], ['h1', 'Second'])
    assert.deepEqual(tags(underTitle(content, 'Roles')), ['h2', 'h3', 'h2'])
  })

  it('moves every heading up when the text starts at h3', () => {
    assert.deepEqual(tags(underTitle(page(['h3', 'A'], ['h4', 'B']), 'FAQ')), ['h2', 'h3'])
  })

  it('leaves a page that already starts at h2 alone', () => {
    const content = page(['h2', 'A'], ['h3', 'B'])
    assert.deepEqual(underTitle(content, 'Mission'), content)
  })
})
