import JobBoardTableABI from 'const/abis/JobBoardTable.json'
import MarketplaceTableABI from 'const/abis/MarketplaceTable.json'
import TeamABI from 'const/abis/Team.json'
import { JOBS_TABLE_ADDRESSES, MARKETPLACE_TABLE_ADDRESSES, TEAM_ADDRESSES } from 'const/config'
import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { toProjectOwnerId } from '@/lib/project/projectOwnerId'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import form from '@/components/layout/Form.module.css'
import TeamJobs from '@/components/subscription/TeamJobs'
import TeamMarketplace from '@/components/subscription/TeamMarketplace'

type ProjectJobsAndMarketplaceProps = {
  section: 'jobs' | 'marketplace'
  projectId: number
  selectedChain: any
  /** Project managers and the project lead. Their writes go through the operator relay. */
  canManage: boolean
  isActive: boolean
}

export default function ProjectJobsAndMarketplace({
  section,
  projectId,
  selectedChain,
  canManage,
  isActive,
}: ProjectJobsAndMarketplaceProps) {
  const { citizen } = useContext(CitizenContext)
  const chainSlug = getChainSlug(selectedChain)
  const ownerId = String(toProjectOwnerId(projectId))

  const jobTableContract = useContract({
    address: JOBS_TABLE_ADDRESSES[chainSlug],
    abi: JobBoardTableABI,
    chain: selectedChain,
  })
  const marketplaceTableContract = useContract({
    address: MARKETPLACE_TABLE_ADDRESSES[chainSlug],
    abi: MarketplaceTableABI,
    chain: selectedChain,
  })
  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
    chain: selectedChain,
  })

  if (section === 'marketplace') {
    return (
      <TeamMarketplace
        selectedChain={selectedChain}
        marketplaceTableContract={marketplaceTableContract}
        teamContract={teamContract}
        teamId={ownerId}
        isManager={canManage}
        isCitizen={citizen}
        flush
      />
    )
  }

  if (!isActive && !canManage) {
    return <p>This project isn&apos;t active, so it has no open roles.</p>
  }

  return (
    <>
      <TeamJobs
        teamId={ownerId}
        jobTableContract={jobTableContract}
        isManager={canManage}
        isCitizen={citizen}
        showWhenEmpty
        flush
      />
      {canManage && (
        <p className={form.hint}>
          {isActive
            ? 'Jobs you post here also show on the jobs board while this project is active.'
            : "This project isn't active, so its jobs don't show on the jobs board."}
        </p>
      )}
    </>
  )
}
