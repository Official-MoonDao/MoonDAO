import type { Job } from '@/components/jobs/Job'
import {
  JOB_COMMITMENT_TYPES,
  JOB_LOCATION_TYPES,
  jobMatchesSearch,
  parseJobMetadata,
} from './jobMetadata'
import { openRoles, type RoleSummary } from './roleSummary'

/** A role on the jobs board. Leaves out how to apply, which is for Citizens. */
export type BoardRole = RoleSummary & {
  owner: string | null
  category: string | null
  commitmentType: string | null
  locationType: string | null
  description: string
  skills: string[]
}

export const ANY = 'any'
export type RoleSort = 'newest' | 'closing'
export type RoleFilters = {
  search: string
  commitment: string
  location: string
  sort: RoleSort
}
export const NO_FILTERS: RoleFilters = {
  search: '',
  commitment: ANY,
  location: ANY,
  sort: 'newest',
}

export function toBoardRoles(jobs: Job[], now?: number): BoardRole[] {
  const byId = new Map(jobs.map((job) => [Number(job.id), job]))
  return openRoles(jobs, now).map((role) => {
    const job = byId.get(role.id)!
    const metadata = parseJobMetadata(job.metadata)
    const category = job.tag?.trim() || null
    return {
      ...role,
      details: category && category !== 'Other' ? [category, ...role.details] : role.details,
      owner: job.teamName?.trim() || null,
      category,
      commitmentType: metadata.commitmentType ?? null,
      locationType: metadata.locationType ?? null,
      description: job.description ?? '',
      skills: metadata.skills ?? [],
    }
  })
}

export function filterRoles(roles: BoardRole[], filters: RoleFilters): BoardRole[] {
  const query = filters.search.trim().toLowerCase()
  return roles
    .filter(
      (role) =>
        (!query ||
          jobMatchesSearch(
            {
              title: role.title,
              description: role.description,
              tag: role.category ?? undefined,
              teamName: role.owner ?? undefined,
            },
            { skills: role.skills },
            query
          )) &&
        (filters.commitment === ANY || role.commitmentType === filters.commitment) &&
        (filters.location === ANY || role.locationType === filters.location)
    )
    .sort((a, b) =>
      filters.sort === 'closing'
        ? (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || b.id - a.id
        : b.id - a.id
    )
}

type Option = { value: string; label: string }

/** The kinds of role on the board now, or nothing when there is no choice to make. */
export function roleOptions(
  roles: BoardRole[],
  field: 'commitmentType' | 'locationType',
  anyLabel: string
): Option[] {
  const types: Option[] = field === 'commitmentType' ? JOB_COMMITMENT_TYPES : JOB_LOCATION_TYPES
  const present = types.filter(({ value }) => roles.some((role) => role[field] === value))
  return present.some(({ value }) => roles.some((role) => role[field] !== value))
    ? [{ value: ANY, label: anyLabel }, ...present]
    : []
}
