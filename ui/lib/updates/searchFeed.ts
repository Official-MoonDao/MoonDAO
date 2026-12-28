import type { UpdateMeta } from './types'

export type FeedKind = 'all' | 'posts' | 'newsletters'

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()

/** The entries of one kind whose title, summary, category or author has every word typed. */
export function searchFeed(entries: UpdateMeta[], kind: FeedKind, search: string): UpdateMeta[] {
  const words = plain(search).split(/\s+/).filter(Boolean)
  return entries.filter((entry) => {
    if (kind !== 'all' && (entry.source === 'newsletter') !== (kind === 'newsletters')) return false
    const text = plain(
      [entry.title, entry.description, entry.category, entry.author, ...entry.tags].join(' ')
    )
    return words.every((word) => text.includes(word))
  })
}
