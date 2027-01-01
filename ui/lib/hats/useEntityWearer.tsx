import { useEffect, useRef, useState } from 'react'
import { getChainSlug } from '../thirdweb/chain'
import { fetchWearerHatsJsonCached } from './fetchWearerHatsCached'
import { hatTreeMatches } from './hatTreeMatches'
import { buildRoleHatToEntityIndex, resolveEntityIdFromWornHat } from './resolveEntityIdFromHat'

export type WornEntity<IdKey extends string> = Record<IdKey, string> & { hats: any[] }

type WearerOptions<IdKey extends string> = {
  /** The hat tree to look in, by chain slug. */
  hatTreeIds: Record<string, string>
  /** Name of the id field on each result, 'teamId' or 'projectId'. */
  idKey: IdKey
}

function normalizeWearerAddresses(input: string | string[] | null | undefined): string[] {
  if (input == null || input === '') return []
  if (Array.isArray(input)) {
    const s = new Set<string>()
    for (const a of input) {
      if (a && typeof a === 'string' && /^0x[a-fA-F0-9]{40}$/i.test(a.trim())) {
        s.add(a.trim().toLowerCase())
      }
    }
    return Array.from(s)
  }
  const t = input.trim()
  if (!/^0x[a-fA-F0-9]{40}$/i.test(t)) return []
  return [t.toLowerCase()]
}

const WEARER_PROPS = encodeURIComponent(
  JSON.stringify({
    currentHats: {
      props: {
        tree: {},
        admin: {
          admin: {
            admin: {},
          },
        },
      },
    },
  })
)

/** Hats in the given tree only — cheap (subgraph/API) before any on-chain index scan */
async function fetchTreeHatsForAddress(
  selectedChain: any,
  wearerAddress: string,
  hatTreeIds: Record<string, string>
): Promise<any[]> {
  try {
    const hats = await fetchWearerHatsJsonCached(selectedChain.id, wearerAddress, WEARER_PROPS)
    if (!hats?.currentHats) return []

    const expectedTree = hatTreeIds[getChainSlug(selectedChain)]
    return hats.currentHats.filter((hat: any) =>
      hat.tree?.id && expectedTree ? hatTreeMatches(hat.tree.id, expectedTree) : false
    )
  } catch {
    return []
  }
}

type EntityId = string | null | undefined

/** Collects every wallet's hats under the team or project they belong to, without repeats. */
function groupHatsByEntity<IdKey extends string>(
  hatLists: any[][],
  entityIds: EntityId[][],
  idKey: IdKey
): WornEntity<IdKey>[] {
  const hatsByEntity = new Map<string, Map<string, any>>()

  hatLists.forEach((hats, i) =>
    hats.forEach((hat, j) => {
      const entityId = entityIds[i][j]
      if (entityId == null || entityId === '') return
      if (!hatsByEntity.has(entityId)) hatsByEntity.set(entityId, new Map())
      const entityHats = hatsByEntity.get(entityId)!
      if (hat?.id && !entityHats.has(hat.id)) {
        entityHats.set(hat.id, { ...hat, [idKey]: entityId })
      }
    })
  )

  return Array.from(hatsByEntity, ([entityId, hats]) => ({
    [idKey]: entityId,
    hats: Array.from(hats.values()),
  })) as WornEntity<IdKey>[]
}

/**
 * Teams or projects whose hats these wallets wear. Use it through `useTeamWearer`
 * or `useProjectWearer`. The list is undefined until the first lookup finishes.
 *
 * @param wearerAddressOrAddresses Active wallet and/or linked wallets that may hold hats
 */
export function useEntityWearer<IdKey extends string>(
  contract: any,
  selectedChain: any,
  wearerAddressOrAddresses: string | string[] | null | undefined,
  { hatTreeIds, idKey }: WearerOptions<IdKey>
) {
  const [entities, setEntities] = useState<WornEntity<IdKey>[] | undefined>(undefined)
  const [isLoading, setIsLoading] = useState(false)

  const addresses = normalizeWearerAddresses(wearerAddressOrAddresses)
  const addressKey = addresses.slice().sort().join(',')

  // thirdweb's getContract() often yields a new object identity without semantic change;
  // depending on `contract` in useEffect can cause an infinite update loop.
  const contractRef = useRef(contract)
  const selectedChainRef = useRef(selectedChain)
  contractRef.current = contract
  selectedChainRef.current = selectedChain

  const contractAddress =
    typeof contract?.address === 'string' ? contract.address.toLowerCase() : undefined
  const chainId = selectedChain?.id

  useEffect(() => {
    let cancelled = false

    async function getWearerHats() {
      const entityContract = contractRef.current
      const sc = selectedChainRef.current
      try {
        setIsLoading(true)
        setEntities(undefined)
        if (addresses.length === 0) {
          if (!cancelled) {
            setEntities([])
          }
          return
        }

        const hatLists = await Promise.all(
          addresses.map((addr) => fetchTreeHatsForAddress(sc, addr, hatTreeIds))
        )
        if (cancelled) return

        if (!hatLists.some((list) => list.length > 0)) {
          if (!cancelled) {
            setEntities([])
          }
          return
        }

        let entityIds: EntityId[][] = await Promise.all(
          hatLists.map((hats) =>
            Promise.all(
              hats.map((hat) => resolveEntityIdFromWornHat(entityContract, hat, undefined))
            )
          )
        )
        if (cancelled) return

        // Some hats only resolve through the full role index, which is slower to build.
        if (entityIds.some((ids) => ids.some((id) => id == null))) {
          let roleHatIndex = await buildRoleHatToEntityIndex(entityContract)
          if (roleHatIndex.size === 0 && !cancelled) {
            await new Promise((r) => setTimeout(r, 450))
            if (!cancelled) {
              roleHatIndex = await buildRoleHatToEntityIndex(entityContract)
            }
          }
          if (cancelled) return
          entityIds = await Promise.all(
            hatLists.map((hats) =>
              Promise.all(
                hats.map((hat) =>
                  resolveEntityIdFromWornHat(entityContract, hat, roleHatIndex).catch(() => null)
                )
              )
            )
          )
        }

        if (cancelled) return
        setEntities(groupHatsByEntity(hatLists, entityIds, idKey))
      } catch (err) {
        console.log(err)
        if (!cancelled) {
          setEntities((prev) => (Array.isArray(prev) && prev.length > 0 ? prev : []))
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    if (contract && selectedChain) {
      getWearerHats()
    } else {
      if (addresses.length > 0) {
        setEntities(undefined)
        setIsLoading(true)
      } else {
        setEntities([])
        setIsLoading(false)
      }
    }

    return () => {
      cancelled = true
    }
    // Primitives only: contract/chain objects from thirdweb are unstable references.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- addressKey tracks wallet list; refs hold latest contract
  }, [contractAddress, chainId, addressKey])

  return { entities, isLoading }
}
