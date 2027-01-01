import type { Root } from 'hast'
import assert from 'node:assert/strict'
import { contentsOf, underTitle } from './underTitle'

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

describe('docs "On this page"', () => {
  const heading = (tagName: string, id: string, ...children: any[]) => ({
    type: 'element' as const,
    tagName,
    properties: { id },
    children: [
      ...children,
      { type: 'element', tagName: 'a', properties: { href: `#${id}` }, children: [text('#')] },
    ],
  })
  const text = (value: string) => ({ type: 'text' as const, value })

  it('leaves out the heading the page drops, and uses the ids of the rest', () => {
    const content: Root = {
      type: 'root',
      children: [
        heading('h1', 'roles', text('Roles')),
        heading('h2', 'part-a--risks', text('Part A \u2014 Risks')),
        heading('h4', 'too-deep', text('Too deep')),
      ],
    }
    assert.deepEqual(contentsOf(content, 'Roles'), [
      { depth: 2, text: 'Part A \u2014 Risks', id: 'part-a--risks' },
    ])
  })

  it('names a heading that is itself a link by its words', () => {
    const link = {
      type: 'element',
      tagName: 'a',
      properties: { href: 'https://example.com/photos' },
      children: [text('Photos')],
    }
    const content: Root = { type: 'root', children: [heading('h2', 'photos', link)] }
    assert.deepEqual(contentsOf(content, 'Bio'), [{ depth: 2, text: 'Photos', id: 'photos' }])
  })
})
