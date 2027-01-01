import TeamABI from 'const/abis/Team.json'
import { DEFAULT_CHAIN_V5, TEAM_ADDRESSES } from 'const/config'
import { useEffect, useMemo, useState } from 'react'
import { useTeamWearer } from '@/lib/hats/useTeamWearer'
import { getLinkedEvmAddresses } from '@/lib/privy/linkedEvmAddresses'
import { loadTeamNames } from '@/lib/tableland/tableNft'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount, usePrivy } from '@/lib/wallet/hooks'
import { NavLink } from '../NavLink'
import styles from '../SiteNav.module.css'

// Names that have already been read from the team table this session.
const teamNameCache = new Map<string, string>()

type UserTeamsListProps = {
  variant: 'desktop' | 'mobile'
  onNavigate?: () => void
}

/**
 * The teams the signed-in user wears a hat for.
 *
 * This was the Teams nav dropdown, which also carried Create a Team, Explore
 * Teams, Jobs and Marketplace — public destinations that now live in the
 * Network group. What is left is only the user's own teams, which is why it
 * sits in the account menu rather than in the public bar: `useTeamWearer` can
 * trigger an on-chain role-hat index scan, and a logged-out visitor should
 * never pay for one.
 */
export function UserTeamsList({ variant, onNavigate }: UserTeamsListProps) {
  const account = useActiveAccount()
  const { user } = usePrivy()
  const wearerAddresses = useMemo(
    () => getLinkedEvmAddresses(user, account?.address),
    [user, account?.address]
  )
  // Teams only exist on the deployment chain (Arbitrum / testnets), not on e.g. Ethereum
  // when the user picks another network in the wallet UI.
  const membershipChain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(membershipChain)
  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    chain: membershipChain,
    abi: TeamABI as any,
  })
  const { userTeams, isLoading } = useTeamWearer(teamContract, membershipChain, wearerAddresses)

  const loading =
    wearerAddresses.length > 0 && (!teamContract || isLoading || userTeams === undefined)

  return (
    <TeamLinks
      teamIds={loading ? undefined : (userTeams ?? []).map((team: any) => String(team.teamId))}
      variant={variant}
      onNavigate={onNavigate}
    />
  )
}

/** Links to these teams. `undefined` while they are being read. */
export function TeamLinks({
  teamIds,
  variant,
  onNavigate,
}: UserTeamsListProps & { teamIds: string[] | undefined }) {
  const names = useTeamNames(teamIds)
  const lineClass = variant === 'desktop' ? styles.note : styles.subNote

  if (!teamIds) return <p className={lineClass}>Loading your teams…</p>
  if (!teamIds.length) return <p className={lineClass}>No teams found.</p>

  return (
    <ul>
      {teamIds.map((id) => (
        <li key={id}>
          <NavLink
            href={`/team/${id}`}
            className={variant === 'desktop' ? styles.item : styles.subLink}
            onClick={onNavigate}
          >
            <span className={styles.clamp}>{names.get(id) ?? `Team ${id}`}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

/** Names for these teams, read in one request. A team that has none yet is left out. */
function useTeamNames(teamIds: string[] | undefined): Map<string, string> {
  const [, setLoads] = useState(0)
  const key = teamIds?.join(',') ?? ''

  useEffect(() => {
    // Team "0" is a real one, the Executive Branch.
    const missing = key.split(',').filter((id) => id !== '' && !teamNameCache.has(id))
    if (!missing.length) return
    let cancelled = false
    loadTeamNames(DEFAULT_CHAIN_V5, missing)
      .then((found) => {
        found.forEach((name, id) => name && teamNameCache.set(id, name))
        if (!cancelled) setLoads((count) => count + 1)
      })
      .catch((error) => console.error('Loading team names failed:', error))
    return () => {
      cancelled = true
    }
  }, [key])

  return teamNameCache
}
