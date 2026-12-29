import { useEffect, useMemo, useState } from 'react'
import { readContract } from 'thirdweb'
import useDiscordUserSearch from '../nance/DiscordUserSearch'
import { getAttribute } from '../utils/nft'
import { socialLink, webHref } from '../utils/profileLinks'
import { discordProfileHref, discordUsername } from './citizenLinks'
import { isProfileComplete, locationName } from './profile'

export function useCitizenData(nft: any, citizenContract: any) {
  const {
    metadata: { attributes },
  } = nft

  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [subIsValid, setSubIsValid] = useState<boolean>(true)

  const isDeleted = useMemo(() => {
    const view = getAttribute(attributes, 'view')?.value
    return view === '' ? true : false
  }, [attributes])

  const socials = useMemo(() => {
    const stored = (trait: string) => getAttribute(attributes, trait)?.value
    return {
      twitter: socialLink('twitter', stored('twitter')),
      instagram: socialLink('instagram', stored('instagram')),
      linkedin: socialLink('linkedin', stored('linkedin')),
      website: webHref(stored('website')),
    }
  }, [attributes])

  const location = useMemo(
    () => locationName(getAttribute(attributes, 'location')?.value),
    [attributes]
  )

  const incompleteProfile = useMemo(() => !isProfileComplete(nft), [nft])

  const discordName = discordUsername(getAttribute(attributes, 'discord')?.value)
  const { data: discordMembers } = useDiscordUserSearch(
    encodeURIComponent(discordName),
    Boolean(discordName)
  )

  useEffect(() => {
    async function checkSubscription() {
      //get unix timestamp for now
      setIsLoading(true)
      const now = Math.floor(Date.now() / 1000)

      try {
        const expiresAt = await readContract({
          contract: citizenContract,
          method: 'expiresAt' as string,
          params: [nft?.metadata?.id],
        })
        setSubIsValid(+expiresAt.toString() > now)
      } catch (err) {
        console.log(err)
      }
      setIsLoading(false)
    }
    if (nft?.metadata && citizenContract) checkSubscription()
  }, [nft?.metadata, citizenContract])

  return {
    socials,
    location,
    discordLink: discordProfileHref(discordMembers, discordName),
    isDeleted,
    subIsValid,
    incompleteProfile,
    isLoading,
  }
}
