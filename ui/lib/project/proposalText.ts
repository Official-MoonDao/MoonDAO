import { PROJECT_ENDED, PROJECT_VOTE_FAILED } from '@/lib/nance/types'

const ABSTRACT = /^(?:#{1,6}\s*\*{0,2}\s*Abstract|\*{0,2}Abstract\*{0,2}\s*$)/im
// Lines a proposal opens with that the page header already shows.
const OPENING = /^\s*(?:#\s.*|<br\s*\/?>|\*{3,}|-{3,}|\*{0,2}(?:Author|Date)\s*:.*)?\s*$/i

const plain = (line: string) =>
  line
    .replace(/[#*_\\]/g, '')
    .trim()
    .toLowerCase()

/** The proposal from its abstract on, or else without the title, author and date it opens with. */
export function proposalText(body: string | undefined, title: string): string {
  const text = body ?? ''
  const abstract = text.search(ABSTRACT)
  // Something long before the abstract is part of the proposal, such as a list of revisions.
  if (abstract !== -1) {
    const before = text.slice(0, abstract).replace(/\(data:[^)]*\)/g, '')
    if (before.length < 1500 || /^#{1,6}\s*Abstract/im.test(text)) return text.slice(abstract)
  }
  const lines = text.split('\n')
  let start = 0
  while (
    start < lines.length &&
    (OPENING.test(lines[start]) || plain(lines[start]) === plain(title))
  ) {
    start++
  }
  return lines.slice(start).join('\n')
}

/** "Author: Ada" or "**Date:** 21 January 2026" from the top of a proposal. */
export function proposalField(body: string | undefined, field: 'Author' | 'Date'): string | null {
  const line = (body ?? '').match(new RegExp(`^\\*{0,2}${field}\\s*:\\*{0,2}\\s*(.+)$`, 'im'))
  return line?.[1].replace(/\*/g, '').trim() || null
}

/** What came of it, in place of the vote's internal status. */
export function projectOutcome(active: number, status: string, isProject: boolean): string {
  if (Number(active) === PROJECT_ENDED) return isProject ? 'Completed' : 'Closed'
  if (Number(active) === PROJECT_VOTE_FAILED) return 'Not approved'
  if (status === 'Approved') return isProject ? 'Active' : 'Approved'
  if (status === 'Temperature Check') return 'In Senate vote'
  if (status === 'Voting') return 'In member vote'
  if (status === 'Cancelled') return 'Not approved'
  return status
}

/** Links on a project are typed in by hand. Anything but a web address is dropped. */
export function webLink(stored: unknown): string {
  const link = typeof stored === 'string' ? stored.trim() : ''
  return /^https?:\/\/[^\s]+\.[^\s]+$/i.test(link) ? link : ''
}
