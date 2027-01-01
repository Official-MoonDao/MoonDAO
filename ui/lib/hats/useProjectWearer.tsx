import { PROJECT_HAT_TREE_IDS } from 'const/config'
import { useEntityWearer } from './useEntityWearer'

/** Projects whose hats any of these wallets wear. */
export function useProjectWearer(
  projectContract: any,
  selectedChain: any,
  wearerAddressOrAddresses: string | string[] | null | undefined
) {
  const { entities, isLoading } = useEntityWearer(
    projectContract,
    selectedChain,
    wearerAddressOrAddresses,
    { hatTreeIds: PROJECT_HAT_TREE_IDS, idKey: 'projectId' }
  )
  return { userProjects: entities, isLoading }
}
