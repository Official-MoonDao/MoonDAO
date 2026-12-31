import { DEFAULT_CHAIN_V5, PROJECT_TABLE_NAMES } from 'const/config'
import { useEffect, useState } from 'react'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { UNTITLED_FALLBACK, getProjectDisplayName } from './getProjectDisplayName'

const PROJECT_TABLE_NAME = PROJECT_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]

type Named = { id: string; name: string }

/**
 * Some projects are stored as "Untitled". Their real title is in the proposal itself, so this
 * looks it up. Returns the titles found so far, by project id.
 */
export function useProjectTitles(projects: Named[]): Record<string, string> {
  const [titles, setTitles] = useState<Record<string, string>>({})
  const ids = projects
    .filter(
      (project) =>
        getProjectDisplayName({ name: project.name }) === UNTITLED_FALLBACK &&
        /^\d+$/.test(project.id)
    )
    .map(({ id }) => id)

  const { data } = useTablelandQuery(
    ids.length > 0
      ? `SELECT id, name, MDP, proposalIPFS FROM ${PROJECT_TABLE_NAME} WHERE id IN (${ids.join(
          ','
        )})`
      : null,
    { revalidateOnFocus: false }
  )

  useEffect(() => {
    if (!Array.isArray(data)) return
    let cancelled = false
    Promise.all(
      data
        .filter((project: any) => project?.proposalIPFS)
        .map((project: any) =>
          fetch(project.proposalIPFS)
            .then((res) => (res.ok ? res.json() : undefined))
            .catch(() => undefined)
            .then((proposal) => [String(project.id), getProjectDisplayName(project, proposal)])
        )
    ).then((found) => {
      if (!cancelled)
        setTitles(Object.fromEntries(found.filter(([, title]) => title !== UNTITLED_FALLBACK)))
    })
    return () => {
      cancelled = true
    }
  }, [data])

  return titles
}
