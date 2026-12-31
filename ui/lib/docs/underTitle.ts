import type { Element, ElementContent, Root } from 'hast'

const isElement = (node: unknown): node is Element =>
  (node as { type?: string } | null)?.type === 'element'

function textOf(node: Element | ElementContent): string {
  if (node.type === 'text') return node.value
  // The "#" link after each heading isn't part of its words.
  if (!('children' in node) || (isElement(node) && node.tagName === 'a')) return ''
  return node.children.map(textOf).join('')
}

const levelOf = (node: unknown): number | null =>
  isElement(node) && /^h[1-6]$/.test(node.tagName) ? Number(node.tagName[1]) : null

/**
 * The page prints its title above the text, as the only `h1`. So a first heading that repeats the
 * title goes, and the others move up or down together until the top ones are `h2`.
 */
export function underTitle(content: Root, title: string): Root {
  const first = content.children.find(isElement)
  const repeats = levelOf(first) === 1 && textOf(first!).trim() === title.trim()
  const children = repeats ? content.children.filter((node) => node !== first) : content.children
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
