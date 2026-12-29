import { useEffect, useState } from 'react'
import { useActiveAccount } from '@/lib/wallet/hooks'
import fetchEmail from '../typeform/fetchEmail'
import { isOffchainCitizen, readOwnProfile } from './privateProfile/client'
import { getAttribute } from '../utils/nft'

export default function useCitizenEmail(nft: any) {
  const account = useActiveAccount()
  const address = account?.address

  const [email, setEmail] = useState<string>()

  useEffect(() => {
    async function getCitizenEmail() {
      if (nft.owner.toLowerCase() !== address?.toLowerCase())
        return setEmail('')
      if (isOffchainCitizen(nft)) {
        const own = await readOwnProfile().catch(() => null)
        return setEmail(own?.state === 'active' ? own.profile.email : '')
      }
      const formResponseId = getAttribute(
        nft?.metadata?.attributes,
        'formId'
      ).value

      try {
        const citizenEmail = await fetchEmail(
          process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID as string,
          formResponseId
        )

        setEmail(citizenEmail)
      } catch (err: any) {
        console.log(err)
      }
    }

    if (nft && address) getCitizenEmail()
  }, [nft, address])

  return email
}
