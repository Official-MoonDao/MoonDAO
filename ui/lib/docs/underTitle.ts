import type { Element, ElementContent, Root } from 'hast'
import type { DocsTocItem } from './types'

const isElement = (node: unknown): node is Element =>
  (node as { type?: string } | null)?.type === 'element'

/** The "#" link after each heading isn't part of its words. */
const isAnchor = (node: ElementContent) =>
  isElement(node) && node.tagName === 'a' && String(node.properties?.href).startsWith('#')

function textOf(node: ElementContent): string {
  if (node.type === 'text') return node.value
  if (!('children' in node) || isAnchor(node)) return ''
  return node.children.map(textOf).join('')
}

const levelOf = (node: unknown): number | null =>
  isElement(node) && /^h[1-6]$/.test(node.tagName) ? Number(node.tagName[1]) : null

function withoutTitle(content: Root, title: string) {
  const first = content.children.find(isElement)
  const repeats = levelOf(first) === 1 && textOf(first!).trim() === title.trim()
  return repeats ? content.children.filter((node) => node !== first) : content.children
}

/** "On this page": the headings a reader sees below the title, by the ids they really have. */
export function contentsOf(content: Root, title: string): DocsTocItem[] {
  return withoutTitle(content, title).flatMap((node) => {
    const level = levelOf(node)
    if (!level || level > 3) return []
    const { properties } = node as Element
    const text = textOf(node as Element).trim()
    return properties?.id && text ? [{ depth: level, text, id: String(properties.id) }] : []
  })
}

/**
 * The page prints its title above the text, as the only `h1`. So a first heading that repeats the
 * title goes, and the others move up or down together until the top ones are `h2`.
 */
export function underTitle(content: Root, title: string): Root {
  const children = withoutTitle(content, title)
  const levels = children.map(levelOf).filter((level): level is number => level !== null)
  const shift = levels.length ? 2 - Math.min(...levels) : 0
  if (!shift) return { ...content, children }
  return {
    ...content,
    children: children.map((node) => {
      const level = levelOf(node)
      return level ? { ...(node as Element), tagName: `h${Math.min(6, level + shift)}` } : node
    }),
  }
}
