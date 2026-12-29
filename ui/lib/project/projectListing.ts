import { PROJECT_ENDED } from '@/lib/nance/types'
import type { Project } from './useProjectData'

/** The project's own name, without the "MoonDAO Project Proposal" that some carry. */
export function projectTitle(name: string | undefined): string {
  const full = (name ?? '').trim()
  const short = full
    .replace(/^moondao\s+(?:project\s+)?proposal\s*[:–—-]\s*/i, '')
    .replace(/\s*[:–—-]\s*moondao\s+(?:project\s+)?proposal$/i, '')
    .trim()
  return short || full || 'Untitled Project'
}

export type Quarter = { quarter: number; year: number }

export const quarterKey = ({ quarter, year }: Quarter) => `${year}-${quarter}`

/** Newest quarter first; projects keep their order within a quarter. */
export function groupProjectsByQuarter(
  projects: Project[]
): (Quarter & { key: string; projects: Project[] })[] {
  const groups = new Map<string, Quarter & { key: string; projects: Project[] }>()
  for (const project of projects) {
    const quarter = { quarter: Number(project.quarter) || 0, year: Number(project.year) || 0 }
    const key = quarterKey(quarter)
    if (!groups.has(key)) groups.set(key, { ...quarter, key, projects: [] })
    groups.get(key)!.projects.push(project)
  }
  return [...groups.values()].sort((a, b) => b.year - a.year || b.quarter - a.quarter)
}

/** Matches the name, or the proposal number as "MDP-12", "mdp12" or "12". */
export function projectMatches(project: Project, search: string): boolean {
  const term = search.trim().toLowerCase()
  if (!term) return true
  const mdp = term.replace(/^mdp[-\s]?/, '')
  return (
    String(project.name ?? '')
      .toLowerCase()
      .includes(term) ||
    (mdp !== '' && String(project.MDP ?? '') === mdp)
  )
}

/** A past project was funded and finished. The other past rows are proposals that didn't pass. */
export const wasCompleted = (project: Project) => Number(project.active) === PROJECT_ENDED

export const hasFinalReport = (project: Project): boolean =>
  Boolean(project.finalReportIPFS || project.finalReportLink)

/** The description as one plain line, without Markdown or the template's own instructions. */
export function projectSummary(description: string | undefined): string {
  return String(description ?? '')
    .replace(
      /This is a high-level description of the idea\.\s*Please use ELI5 \(.*?\) wording and summarize things for anyone to understand what you want to achieve\./gi,
      ''
    )
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Stored as a number or a string; missing until the proposal loads, and on some old ones. */
export function budgetLabel(usd: number | string | null | undefined): string {
  const amount = Number(usd)
  if (usd === null || usd === undefined || usd === '' || !Number.isFinite(amount)) {
    return 'Budget not listed'
  }
  return `Budget: $${amount.toLocaleString('en-US')}`
}
