import ProjectABI from 'const/abis/Project.json'
import { DEFAULT_CHAIN_V5, PROJECT_ADDRESSES, PROJECT_TABLE_NAMES } from 'const/config'
import { useMemo } from 'react'
import { mutate } from 'swr'
import { useProjectWearer } from '@/lib/hats/useProjectWearer'
import { proposalIdPrefix } from '@/lib/nance/constants'
import { getLinkedEvmAddresses } from '@/lib/privy/linkedEvmAddresses'
import { useUserProposals, type UserProposal } from '@/lib/project/useUserProposals'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount, usePrivy } from '@/lib/wallet/hooks'
import { NavLink } from '../NavLink'
import styles from '../SiteNav.module.css'

type UserProjectsListProps = {
  variant: 'desktop' | 'mobile'
  onNavigate?: () => void
}

type ProjectRow = { id: number | string; name?: string; MDP?: number | string | null }

/**
 * The signed-in user's projects and authored proposals.
 *
 * This was the Projects nav dropdown, which also carried Propose Project,
 * Explore Projects, Submit Contribution, Projects Overview and Proposal
 * Template — public destinations that now live in the Projects group or the
 * footer. Only the user's own work remains, so it belongs in the account menu.
 */
export function UserProjectsList({ variant, onNavigate }: UserProjectsListProps) {
  const account = useActiveAccount()
  const { user } = usePrivy()
  const wearerAddresses = useMemo(
    () => getLinkedEvmAddresses(user, account?.address),
    [user, account?.address]
  )
  const membershipChain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(membershipChain)
  const projectContract = useContract({
    address: PROJECT_ADDRESSES[chainSlug],
    chain: membershipChain,
    abi: ProjectABI as any,
  })
  const { userProjects, isLoading } = useProjectWearer(
    projectContract,
    membershipChain,
    wearerAddresses
  )

  // Fetch user's authored proposals from Tableland (check all linked wallets)
  const {
    proposals,
    isLoading: proposalsLoading,
    error: proposalsError,
  } = useUserProposals(wearerAddresses)

  // Projects are held by token id, but their pages are addressed by MDP number.
  const projectIds = (userProjects ?? [])
    .map((project) => Number.parseInt(project.projectId, 10))
    .filter((id) => Number.isSafeInteger(id))
  const tableName = PROJECT_TABLE_NAMES[chainSlug]
  const {
    data: rows,
    isLoading: rowsLoading,
    error: rowsError,
    mutate: readRowsAgain,
  } = useTablelandQuery(
    tableName && projectIds.length
      ? `SELECT id, name, MDP FROM ${tableName} WHERE id IN (${projectIds.join(',')})`
      : null
  )

  const loading =
    wearerAddresses.length > 0 &&
    (!projectContract ||
      isLoading ||
      userProjects === undefined ||
      proposalsLoading ||
      (rowsLoading && !rows))

  const retry = () => {
    void readRowsAgain()
    void mutate((key) => typeof key === 'string' && key.startsWith('/api/tableland/user-proposals'))
  }

  return (
    <ProjectLinks
      projects={loading ? undefined : Array.isArray(rows) ? rows : []}
      proposals={proposals ?? []}
      onRetry={rowsError || proposalsError ? retry : undefined}
      variant={variant}
      onNavigate={onNavigate}
    />
  )
}

type ProjectLinksProps = UserProjectsListProps & {
  /** `undefined` while they are being read. */
  projects: ProjectRow[] | undefined
  proposals: UserProposal[]
  /** Set when some of them couldn't be read. */
  onRetry?: () => void
}

/** Links to these projects, then to the proposals that did not become one. */
export function ProjectLinks({
  projects,
  proposals,
  onRetry,
  variant,
  onNavigate,
}: ProjectLinksProps) {
  const isDesktop = variant === 'desktop'
  const lineClass = isDesktop ? styles.note : styles.subNote
  const itemClass = isDesktop ? styles.item : styles.subLink

  if (!projects) return <p className={lineClass}>Loading your projects…</p>

  const projectMDPs = new Set(projects.map((project) => Number(project.MDP)))
  const others = proposals.filter((proposal) => !projectMDPs.has(Number(proposal.MDP)))

  const links = [
    ...projects.map((project) => ({
      key: `project-${project.id}`,
      href: `/project/${project.MDP ?? project.id}`,
      name: project.name || `Project ${project.id}`,
    })),
    ...others.map((proposal) => ({
      key: `proposal-${proposal.MDP}`,
      href: `/project/${proposal.MDP}`,
      name: `${proposalIdPrefix}${proposal.MDP}: ${proposal.title}`,
    })),
  ]

  return (
    <>
      {links.length > 0 && (
        <ul>
          {links.map((link) => (
            <li key={link.key}>
              <NavLink href={link.href} className={itemClass} onClick={onNavigate}>
                <span className={styles.clamp}>{link.name}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
      {onRetry ? (
        <div className={lineClass}>
          <p>Some of your projects didn&apos;t load.</p>
          <button type="button" className={styles.retry} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        !links.length && (
          <NavLink href="/proposals" className={itemClass} onClick={onNavigate}>
            No projects found. Propose one
          </NavLink>
        )
      )}
    </>
  )
}
