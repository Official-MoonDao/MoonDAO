import { MOONDAO_HAT_TREE_IDS } from 'const/config'
import { useEntityWearer } from './useEntityWearer'

/** Teams whose hats any of these wallets wear. */
export function useTeamWearer(
  teamContract: any,
  selectedChain: any,
  wearerAddressOrAddresses: string | string[] | null | undefined
) {
  const { entities, isLoading } = useEntityWearer(
    teamContract,
    selectedChain,
    wearerAddressOrAddresses,
    { hatTreeIds: MOONDAO_HAT_TREE_IDS, idKey: 'teamId' }
  )
  return { userTeams: entities, isLoading }
}
