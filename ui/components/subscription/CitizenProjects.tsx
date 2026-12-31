import ProjectABI from 'const/abis/Project.json'
import { PROJECT_ADDRESSES, PROJECT_TABLE_NAMES } from 'const/config'
import Link from 'next/link'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useProjectWearer } from '@/lib/hats/useProjectWearer'
import { proposalIdPrefix } from '@/lib/nance/constants'
import { PROJECT_ACTIVE, PROJECT_ENDED, PROJECT_PENDING } from '@/lib/nance/types'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { Project } from '@/lib/project/useProjectData'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import ProfileSection from '../profile/ProfileSection'
import styles from '../profile/Records.module.css'

type CitizenProjectsProps = {
  ownerAddress: string
  /** Called once it is known whether there is anything to show. */
  onSettled?: (hasProjects: boolean) => void
}

function projectStatusLabel(active: number): string {
  if (active === PROJECT_ACTIVE) return 'Active'
  if (active === PROJECT_PENDING) return 'Pending'
  if (active === PROJECT_ENDED) return 'Completed'
  return 'Past'
}

function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    const yearDiff = Number(b.year) - Number(a.year)
    if (yearDiff !== 0) return yearDiff
    const quarterDiff = Number(b.quarter) - Number(a.quarter)
    if (quarterDiff !== 0) return quarterDiff
    return Number(b.id) - Number(a.id)
  })
}

export default function CitizenProjects({ ownerAddress, onSettled }: CitizenProjectsProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)

  const projectContract = useContract({
    address: PROJECT_ADDRESSES[chainSlug],
    abi: ProjectABI as any,
    chain: selectedChain,
  })

  const { userProjects, isLoading: isLoadingHats } = useProjectWearer(
    projectContract,
    selectedChain,
    ownerAddress
  )

  const projectIds = useMemo(() => {
    if (!userProjects?.length) return []
    return userProjects
      .map((entry: { projectId: string }) => Number(entry.projectId))
      .filter((id: number) => Number.isFinite(id) && id > 0)
  }, [userProjects])

  const statement = useMemo(() => {
    if (!projectIds.length) return null
    const tableName = PROJECT_TABLE_NAMES[chainSlug]
    if (!tableName) return null
    return `SELECT * FROM ${tableName} WHERE id IN (${projectIds.join(',')})`
  }, [projectIds, chainSlug])

  const {
    data: rows,
    isLoading: isLoadingRows,
    error: rowsError,
  } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
  })

  const [resolvedNames, setResolvedNames] = useState<Record<number, string>>({})

  const projects = useMemo(() => {
    if (!rows?.length) return []
    return sortProjects((rows as Project[]).filter((project) => !isBlockedProject(project)))
  }, [rows])

  useEffect(() => {
    if (!projects.length) return

    let cancelled = false
    ;(async () => {
      const updates: Record<number, string> = {}
      await Promise.allSettled(
        projects.map(async (project) => {
          const stored = getProjectDisplayName(project)
          if (stored !== 'Untitled Project' || !project.proposalIPFS) return
          try {
            const res = await fetch(project.proposalIPFS)
            const json = await res.json()
            const resolved = getProjectDisplayName(project, json)
            if (resolved !== 'Untitled Project') {
              updates[project.id] = resolved
            }
          } catch {
            // Keep stored name
          }
        })
      )
      if (!cancelled && Object.keys(updates).length > 0) {
        setResolvedNames((prev) => ({ ...prev, ...updates }))
      }
    })()

    return () => {
      cancelled = true
    }
  }, [projects])

  const isLoading =
    isLoadingHats ||
    userProjects === undefined ||
    (projectIds.length > 0 && !rowsError && (isLoadingRows || rows === undefined))
  const hasProjects = projects.length > 0
  const failed = !hasProjects && Boolean(rowsError)

  useEffect(() => {
    if (!isLoading) onSettled?.(hasProjects || failed)
  }, [isLoading, hasProjects, failed, onSettled])

  if (isLoading) return null
  if (failed) {
    return (
      <ProfileSection id="projects" title="Projects">
        <p className={styles.meta}>Projects couldn’t be loaded. Reload the page to try again.</p>
      </ProfileSection>
    )
  }
  if (!hasProjects) return null

  return (
    <ProfileSection id="projects" title="Projects">
      <ul className={styles.records}>
        {projects.map((project) => {
          const displayName = resolvedNames[project.id] ?? getProjectDisplayName(project)
          const details = [
            project.MDP ? `${proposalIdPrefix}${project.MDP}` : null,
            project.year && project.quarter ? `Q${project.quarter} ${project.year}` : null,
            projectStatusLabel(project.active),
          ]

          return (
            <li key={project.id}>
              <Link href={`/project/${project.MDP || project.id}`} className={styles.record}>
                <h3 className={styles.recordTitle}>{displayName}</h3>
                <p className={styles.meta}>{details.filter(Boolean).join(' · ')}</p>
              </Link>
            </li>
          )
        })}
      </ul>
    </ProfileSection>
  )
}
