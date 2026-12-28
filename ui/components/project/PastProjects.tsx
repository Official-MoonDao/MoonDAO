import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  groupProjectsByQuarter,
  projectMatches,
  type Quarter,
  wasCompleted,
} from '@/lib/project/projectListing'
import { Project } from '@/lib/project/useProjectData'
import DirectoryEmpty from '../directory/DirectoryEmpty'
import DirectorySearch from '../directory/DirectorySearch'
import DirectorySelect from '../directory/DirectorySelect'
import ProjectList from './ProjectList'
import directory from '../directory/Directory.module.css'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProjectList.module.css'

type Outcome = 'completed' | 'not-approved'

const ALL = 'all'
const PAGE_SIZE = 12

// Member Vote tallies only live in the Proposals table from Q2 2026 on;
// earlier quarters have no member vote audit to link to.
const FIRST_MEMBER_VOTE_AUDIT = { year: 2026, quarter: 2 }

function hasMemberVoteAudit({ year, quarter }: Quarter): boolean {
  return (
    year > FIRST_MEMBER_VOTE_AUDIT.year ||
    (year === FIRST_MEMBER_VOTE_AUDIT.year && quarter >= FIRST_MEMBER_VOTE_AUDIT.quarter)
  )
}

export function hasFinalReport(p: Project): boolean {
  return Boolean(p.finalReportIPFS || p.finalReportLink)
}

const label = ({ quarter, year }: Quarter) => `Q${quarter || '?'} ${year || ''}`.trim()

export default function PastProjects({ projects }: { projects: Project[] }) {
  const [search, setSearch] = useState('')
  const [quarter, setQuarter] = useState(ALL)
  const [limit, setLimit] = useState(PAGE_SIZE)

  const [outcome, setOutcome] = useState<Outcome>('completed')

  const completed = useMemo(() => projects.filter(wasCompleted), [projects])
  const notApproved = useMemo(() => projects.filter((p) => !wasCompleted(p)), [projects])
  const chosen = outcome === 'completed' ? completed : notApproved
  const groups = useMemo(() => groupProjectsByQuarter(chosen), [chosen])
  const selected = groups.find(({ key }) => key === quarter)

  const matches = useMemo(
    () =>
      groups
        .filter(({ key }) => quarter === ALL || key === quarter)
        .flatMap((group) => group.projects)
        .filter((project) => projectMatches(project, search)),
    [groups, quarter, search]
  )
  const shown = groupProjectsByQuarter(matches.slice(0, limit))
  const remaining = matches.length - limit

  if (projects.length === 0) return <DirectoryEmpty message="No past projects yet." />

  return (
    <>
      <div className={directory.controls}>
        <DirectorySearch
          value={search}
          placeholder="Search by name or MDP number"
          onChange={(value) => {
            setSearch(value)
            setLimit(PAGE_SIZE)
          }}
        />
        <DirectorySelect
          label="Outcome"
          value={outcome}
          onChange={(value) => {
            setOutcome(value as Outcome)
            setQuarter(ALL)
            setLimit(PAGE_SIZE)
          }}
          options={[
            { value: 'completed', label: `Completed (${completed.length})` },
            { value: 'not-approved', label: `Not approved (${notApproved.length})` },
          ]}
        />
        <DirectorySelect
          label="Quarter"
          value={quarter}
          onChange={(value) => {
            setQuarter(value)
            setLimit(PAGE_SIZE)
          }}
          options={[
            { value: ALL, label: 'Every quarter' },
            ...groups.map((group) => ({
              value: group.key,
              label: `${label(group)} (${group.projects.length})`,
            })),
          ]}
        />
      </div>

      {selected && (
        <p className={styles.audits}>
          {hasMemberVoteAudit(selected) && (
            <Link href={`/projects/audit?quarter=${selected.quarter}&year=${selected.year}`}>
              {label(selected)} vote audit
            </Link>
          )}
          <Link href={`/projects/retro-audit?quarter=${selected.quarter}&year=${selected.year}`}>
            {label(selected)} rewards audit
          </Link>
        </p>
      )}

      {shown.length === 0 && (
        <DirectoryEmpty
          message={
            search.trim()
              ? `No projects here match "${search.trim()}".`
              : 'Nothing to show here yet.'
          }
          action={
            search.trim() || quarter !== ALL
              ? {
                  label: 'Show all',
                  onClick: () => {
                    setSearch('')
                    setQuarter(ALL)
                  },
                }
              : undefined
          }
        />
      )}

      {shown.map((group) => (
        <section key={group.key} className={styles.group}>
          <h2 className={`${home.title} ${styles.groupTitle}`}>{label(group)}</h2>
          <ProjectList projects={group.projects} heading="h3" />
        </section>
      ))}

      {remaining > 0 && (
        <button
          type="button"
          className={`${home.ghost} ${styles.more}`}
          onClick={() => setLimit((count) => count + PAGE_SIZE)}
        >
          Show more ({remaining} left)
        </button>
      )}
    </>
  )
}
