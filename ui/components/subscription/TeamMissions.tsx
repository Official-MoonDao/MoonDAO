import { BLOCKED_MISSIONS } from 'const/whitelist'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { readContract } from 'thirdweb'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import StandardDetailCard from '../layout/StandardDetailCard'
import { Mission } from '../mission/MissionCard'
import ProfileSection from '../profile/ProfileSection'
import home from '../home/citizen/CitizenHome.module.css'

type TeamMissionsProps = {
  teamId: number
  isManager: boolean
  missionTableContract: any
  jbControllerContract: any
  missions?: Mission[]
}

export default function TeamMissions({
  teamId,
  isManager,
  missionTableContract,
  jbControllerContract,
  missions: externalMissions,
}: TeamMissionsProps) {
  const [internalMissions, setInternalMissions] = useState<Mission[]>()
  const [tableName, setTableName] = useState<string | null>(null)

  const missions = externalMissions || internalMissions
  const shouldFetch = !externalMissions

  useEffect(() => {
    async function getTableName() {
      if (!missionTableContract || !shouldFetch) return
      try {
        const name: any = await readContract({
          contract: missionTableContract,
          method: 'getTableName' as string,
          params: [],
        })
        setTableName(name)
      } catch (error) {
        console.error('Error fetching table name:', error)
      }
    }
    getTableName()
  }, [missionTableContract, shouldFetch])

  const statement =
    shouldFetch && tableName ? `SELECT * FROM ${tableName} WHERE teamId = ${teamId}` : null
  const { data: rows } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
  })

  useEffect(() => {
    async function processRows() {
      if (!rows || !jbControllerContract || !shouldFetch) return

      const missions = await Promise.all(
        rows.map(async (row: any) => {
          const metadataURI: any = await readContract({
            contract: jbControllerContract,
            method: 'uriOf' as string,
            params: [row.projectId],
          })
          const metadataRes = await fetch(
            `https://ipfs.io/ipfs/${metadataURI?.replace('ipfs://', '')}`
          )
          const metadata = await metadataRes.json()

          return {
            id: row.id,
            teamId: row.teamId,
            projectId: row.projectId,
            fundingGoal: row.fundingGoal,
            metadata: metadata,
          }
        })
      )
      const filteredMissions = missions.filter((mission) => {
        return !BLOCKED_MISSIONS.has(mission.id)
      })
      setInternalMissions(filteredMissions.toReversed())
    }

    processRows()
  }, [rows, jbControllerContract, shouldFetch])

  if (!missions?.[0]) return null

  return (
    <ProfileSection
      id="team-missions"
      title={missions.length > 1 ? 'Missions' : 'Mission'}
      action={
        isManager && (
          <Link href="/launch" className={home.ghost}>
            Create a mission
          </Link>
        )
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {missions.map((mission) => (
          <StandardDetailCard
            key={mission.id}
            title={mission.metadata?.name}
            paragraph={mission.metadata?.tagline}
            image={getIPFSGateway(mission.metadata?.logoUri)}
            link={`/mission/${mission.id}`}
          />
        ))}
      </div>
    </ProfileSection>
  )
}
