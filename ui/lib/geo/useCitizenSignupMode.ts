import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { startedPrivateSignup } from '@/lib/citizen/privateProfile/client'
import { europeSignupFlag, type SignupMode } from '@/lib/citizen/privateProfile/shared'
import useRegionRestriction from '@/lib/geo/useRegionRestriction'
import fetcher from '@/lib/swr/fetcher'

type GeoResponse = { country: string | null; citizenSignup?: SignupMode }

/**
 * Which citizen signup to show, or null while that is being worked out. The
 * server decides from the visitor's country; `statedCountry` is what they
 * picked when it could not tell. A signup that started private stays private,
 * so a trip abroad or a VPN never puts a European's profile on-chain.
 */
export default function useCitizenSignupMode(statedCountry: string | null): SignupMode | null {
  const open = europeSignupFlag()
  const region = useRegionRestriction()
  const { data, error } = useSWR<GeoResponse>(
    open ? `/api/geo/country${statedCountry ? `?stated=${statedCountry}` : ''}` : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      dedupingInterval: 60 * 60 * 1000,
      errorRetryCount: 3,
    }
  )
  const [startedPrivate, setStartedPrivate] = useState<boolean | null>(null)
  useEffect(() => setStartedPrivate(startedPrivateSignup()), [])
  // Once this page has shown the private flow it must not turn into the public
  // one halfway through, for example after paying from another network.
  const isPrivate = data?.citizenSignup === 'private'
  useEffect(() => {
    if (isPrivate) setStartedPrivate(true)
  }, [isPrivate])

  if (!open) {
    if (region.isLoading) return null
    return region.isRestricted ? 'restricted' : 'standard'
  }
  if (startedPrivate === null) return null
  const mode = data?.citizenSignup ?? (error ? 'ask' : null)
  if (mode && mode !== 'restricted' && startedPrivate) return 'private'
  return mode
}
