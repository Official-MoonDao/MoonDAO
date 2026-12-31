import { citizenLabel } from '@/lib/citizen/privateProfile/shared'

type PrettyLinkData = {
  name: string
  id: string | number
}

type Options = {
  allHaveTokenId?: boolean
}

const idOnly = new Set<string>()

/**
 * A hidden citizen sees their own name on the site. Links are different: they
 * get shared, logged, and measured, so theirs carry only the citizen id.
 */
export const keepNameOutOfLinks = (id: string | number) => void idOnly.add(String(id))
export const isIdOnlyLink = (id: string | number) => idOnly.has(String(id))

export function generatePrettyLinks(
  prettyLinkData: PrettyLinkData[],
  options: Options = {}
) {
  const prettyLinks: Record<string, string | number> = {}
  const idToPrettyLink: Record<string | number, string> = {}

  for (let i = 0; i < prettyLinkData.length; i++) {
    const name = prettyLinkData[i]?.name?.toLowerCase()
    const id = prettyLinkData[i]?.id

    if (name && id !== null && id !== undefined) {
      let prettyLink = generatePrettyLink(name)

      if (options?.allHaveTokenId) {
        prettyLink = `${prettyLink}-${id}`
      } else {
        while (prettyLinks.hasOwnProperty(prettyLink)) {
          prettyLink = `${prettyLink}-${id}`
        }
      }

      prettyLinks[prettyLink] = id
      idToPrettyLink[id] = prettyLink
    }
  }

  // Return the object
  return { prettyLinks, idToPrettyLink }
}

export function generatePrettyLinkWithId(name: string, id: string | number) {
  if (id !== null && id !== undefined && isIdOnlyLink(id)) return String(id)
  if (name && id !== null && id !== undefined) {
    // "Citizen #271" says nothing the id doesn't.
    if (name.toLowerCase() === citizenLabel(id).toLowerCase()) return String(id)
    // A path ends at "#" or "?", which would cut off the id.
    return `${generatePrettyLink(name.replace(/[#?]/g, ''))}-${id}`
  }
}

export function generatePrettyLink(name: string) {
  return name.toLowerCase().replace(/\s+/g, '-')
}
