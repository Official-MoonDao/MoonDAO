import Link from 'next/link'
import { useEffect, useState } from 'react'
import { loadOwnerNft } from '@/lib/tableland/tableNft'
import DirectoryImage from '../directory/DirectoryImage'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import form from '../layout/Form.module.css'
import styles from './Launch.module.css'

type Team = { teamId: string | number }

type MissionTeamPickerProps = {
  id: string
  teams: Team[]
  loading: boolean
  signedIn: boolean
  selectedId: string | undefined
  onSelect: (teamId: any) => void
  selectedChain: any
  error?: string
}

function useTeamName(selectedChain: any, teamId: string | number) {
  const [team, setTeam] = useState<{ name: string; image?: string }>()
  useEffect(() => {
    let cancelled = false
    const fallback = { name: `Team ${teamId}` }
    loadOwnerNft(selectedChain, teamId)
      .then((nft: any) => {
        if (cancelled) return
        setTeam({ name: nft?.metadata?.name || fallback.name, image: nft?.metadata?.image })
      })
      .catch((error) => {
        console.error('Error fetching team profile:', error)
        if (!cancelled) setTeam(fallback)
      })
    return () => {
      cancelled = true
    }
  }, [selectedChain, teamId])
  return team
}

function TeamName({ teamId, selectedChain }: { teamId: string | number; selectedChain: any }) {
  const team = useTeamName(selectedChain, teamId)
  return (
    <>
      <span className={styles.teamImage}>
        {team && <DirectoryImage src={team.image} name={team.name} sizes="56px" />}
      </span>
      <span className={styles.teamName}>{team ? team.name : 'Loading…'}</span>
    </>
  )
}

/** Says so when the teams are slow, so nobody waits on a spinner for good. */
function LoadingTeams() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className={styles.loadingTeams}>
      <LoadingSpinner width="w-5" height="h-5" />
      <p>
        {slow
          ? 'Your teams are taking a while to load. Reload the page to try again. Your draft is saved.'
          : 'Loading your teams…'}
      </p>
    </div>
  )
}

/** The team a mission belongs to. Only teams the person manages are offered. */
export default function MissionTeamPicker({
  id,
  teams,
  loading,
  signedIn,
  selectedId,
  onSelect,
  selectedChain,
  error,
}: MissionTeamPickerProps) {
  return (
    <fieldset id={id} tabIndex={-1} className={styles.teams}>
      <legend className={form.label}>Team</legend>
      {!signedIn && teams.length === 0 ? (
        <p className={styles.quietText}>Sign in to choose your team.</p>
      ) : loading ? (
        <LoadingTeams />
      ) : teams.length === 0 ? (
        <p className={styles.quietText}>
          You don’t manage a team yet. <Link href="/team">Create a team</Link>, or ask a team to
          make you a manager.
        </p>
      ) : teams.length === 1 ? (
        <div className={styles.team}>
          <TeamName teamId={teams[0].teamId} selectedChain={selectedChain} />
        </div>
      ) : (
        <div className={styles.teamList}>
          {teams.map(({ teamId }) => (
            <label key={String(teamId)} className={styles.team}>
              <input
                type="radio"
                name="mission-team"
                checked={String(selectedId) === String(teamId)}
                onChange={() => onSelect(teamId)}
              />
              <TeamName teamId={teamId} selectedChain={selectedChain} />
            </label>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className={form.error}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
