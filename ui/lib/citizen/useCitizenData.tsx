import { useEffect, useMemo, useState } from 'react'
import { readContract } from 'thirdweb'
import useDiscordUserSearch from '../nance/DiscordUserSearch'
import { getAttribute } from '../utils/nft'
import { addHttpsIfMissing } from '../utils/strings'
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
    const citizenTwitter = getAttribute(attributes, 'twitter')?.value
    const citizenDiscord = getAttribute(attributes, 'discord')?.value
    const citizenWebsite = getAttribute(attributes, 'website')?.value
    const citizenInstagram = getAttribute(attributes, 'instagram')?.value
    const citizenLinkedin = getAttribute(attributes, 'linkedin')?.value

    const formattedTwitter =
      !citizenTwitter || citizenTwitter === ''
        ? ''
        : citizenTwitter?.startsWith('https://x.com/') ||
          citizenTwitter?.startsWith('https://twitter.com/')
        ? citizenTwitter
        : `https://x.com/${citizenTwitter?.replace('https://', '')}`

    return {
      twitter: formattedTwitter,
      discord: citizenDiscord?.replace('@', ''),
      website: citizenWebsite ? addHttpsIfMissing(citizenWebsite) : '',
      instagram: citizenInstagram ? addHttpsIfMissing(citizenInstagram) : '',
      linkedin: citizenLinkedin ? addHttpsIfMissing(citizenLinkedin) : '',
    }
  }, [attributes])

  const location = useMemo(
    () => locationName(getAttribute(attributes, 'location')?.value),
    [attributes]
  )

  const incompleteProfile = useMemo(() => !isProfileComplete(nft), [nft])

  const discordUser = useDiscordUserSearch(socials?.discord, true)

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
    discordLink: `https://discord.com/users/${discordUser?.data?.[0]?.user?.id}`,
    isDeleted,
    subIsValid,
    incompleteProfile,
    isLoading,
  }
}
