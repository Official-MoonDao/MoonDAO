import { GCP_HSM_SIGNER_ADDRESS } from 'const/config'
import { PROJECT_ENDED, PROJECT_VOTE_FAILED } from '@/lib/nance/types'

const ABSTRACT = /^(?:#{1,6}\s*\*{0,2}\s*Abstract|\*{0,2}Abstract\*{0,2}\s*$)/im
// Lines a proposal opens with that say nothing the page header doesn't.
const OPENING = /^\s*(?:<br\s*\/?>|\*{3,}|-{3,}|\*{0,2}(?:Author|Date)\s*:.*)?\s*$/i

const plain = (line: string) =>
  line
    .replace(/[#*_\\]/g, '')
    .trim()
    .toLowerCase()

/** A line that is the title again, such as "# MDP-12: Rover". Other headings are the author's. */
function repeatsTitle(line: string, title: string): boolean {
  const words = plain(line)
  const name = plain(title)
  if (words === name) return true
  if (!/^\s*#\s/.test(line)) return false
  if (words === 'untitled') return true
  if (!name || !words) return false
  return words.includes(name) || (name.includes(words) && words.length * 2 > name.length)
}

/** A report without a first line that repeats the page's title. */
export function withoutTitle(body: string, title: string): string {
  const text = body.replace(/^\uFEFF/, '').trimStart()
  const [first] = text.split('\n', 1)
  return repeatsTitle(first, title) ? text.slice(first.length).trimStart() : text
}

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
    (OPENING.test(lines[start]) || repeatsTitle(lines[start], title))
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

/** The result stored beside a governance proposal's votes when its member vote closed. */
export type LockedTally = {
  passed: boolean
  forPctOfDecided: number
  forVP: number
  againstVP: number
  abstainVP: number
}

/** Votes and the result share a table, so only a row MoonDAO's server wrote is the result. */
export function isServerRow(row: { address?: string }): boolean {
  return row.address?.toLowerCase() === GCP_HSM_SIGNER_ADDRESS.toLowerCase()
}

export function lockedTally(row: { address?: string; vote?: unknown }): LockedTally | null {
  if (!isServerRow(row)) return null
  try {
    const stored: any = typeof row.vote === 'string' ? JSON.parse(row.vote) : row.vote
    const tally = stored?.kind === 'snapshot' ? stored.tally : null
    if (typeof tally?.passed !== 'boolean') return null
    const { passed, forPctOfDecided, forVP, againstVP, abstainVP } = tally
    const numbers = [forPctOfDecided, forVP, againstVP, abstainVP]
    return numbers.every(Number.isFinite)
      ? { passed, forPctOfDecided, forVP, againstVP, abstainVP }
      : null
  } catch {
    return null
  }
}

/**
 * What came of it, in place of the vote's internal status. The projects table marks some
 * governance proposals as failed although they passed, so for those the locked tally decides.
 * `isProject` is undefined when the proposal didn't load, so nothing says which kind it is.
 */
export function projectOutcome(
  active: number,
  status: string,
  isProject: boolean | undefined,
  passed?: boolean
): string {
  if (Number(active) === PROJECT_ENDED) return isProject ? 'Completed' : 'Closed'
  if (Number(active) === PROJECT_VOTE_FAILED) {
    if (!isProject && passed === undefined) return 'Vote closed'
    return !isProject && passed ? 'Approved' : 'Not approved'
  }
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
