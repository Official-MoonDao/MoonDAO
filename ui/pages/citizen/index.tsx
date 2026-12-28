import type { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import { useContext, useState } from 'react'
import { europeSignupFlag } from '@/lib/citizen/privateProfile/shared'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import useCitizenSignupMode from '@/lib/geo/useCitizenSignupMode'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { displayedYearUsd, FALLBACK_CITIZEN_YEAR_USD } from '@/lib/subscription/publicYearPrice'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Head from '@/components/layout/Head'
import CountryStep from '@/components/onboarding/CountryStep'
import CreateCitizen from '@/components/onboarding/CreateCitizen'
import RegionRestrictedNotice from '@/components/onboarding/RegionRestrictedNotice'
import OnboardingShell from '@/components/onboarding/flow/OnboardingShell'
import Spinner from '@/components/onboarding/flow/Spinner'

type CitizenPageProps = {
  citizenYearUsd?: number
  citizenYearEth?: number | null
}

export default function Join({
  citizenYearUsd = FALLBACK_CITIZEN_YEAR_USD,
  citizenYearEth = null,
}: CitizenPageProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const router = useRouter()
  const livePriceEth = usePublicYearEth('citizen')
  const { data: livePriceUsd } = useETHPrice(livePriceEth ?? 0)

  const displayedPriceEth = livePriceEth ?? citizenYearEth ?? null
  const displayedPriceUsd = displayedYearUsd(
    livePriceUsd,
    citizenYearUsd,
    FALLBACK_CITIZEN_YEAR_USD
  )

  // EU/EEA visitors may browse the site but cannot permanently store personal
  // data on chain (GDPR). Only a *confirmed* restricted country is turned away
  // here. A failed lookup lets the visitor through, because treating it as
  // restricted used to block people elsewhere whose request had simply failed.
  // The server enforces the rule either way (see enforceRegionNotRestricted).
  // The screen shows while the lookup runs, but nothing can be paid until it ends.
  //
  // With NEXT_PUBLIC_EUROPE_SIGNUP on, EU, EEA and UK visitors get the same flow
  // with their profile kept off-chain, and an unknown country is asked for. Then
  // nothing shows until the lookup ends: the regular flow saves what people type
  // to places a European's details must not go.
  const [statedCountry, setStatedCountry] = useState<string | null>(null)
  const signupMode = useCitizenSignupMode(statedCountry)
  const isPrivate = signupMode === 'private'

  useChainDefault()

  // A one-time magic-link invite (`?invite=<token>`) is verified server-side.
  // 100% off invites become a sponsored mint after that check. Partial
  // discounts stay paid, so the token alone must not mark the page as free.
  const inviteToken = typeof router.query.invite === 'string' ? router.query.invite : undefined
  const freeMint = router.query.freeMint === 'true'
  const leave = () => void router.push('/')

  return (
    <>
      <Head
        title={'Become a Citizen'}
        description={
          'The Space Acceleration Network is a global startup society focused on building a permanent settlement on the Moon and beyond.'
        }
        image="https://ipfs.io/ipfs/QmUG1fcYnnzkhTFwSvMAy1gcFcq99VCk3Eps1L9g6qkt49"
      />
      {signupMode === 'restricted' ? (
        <RegionRestrictedNotice type="citizen" />
      ) : signupMode === 'ask' ? (
        <CountryStep onSelect={setStatedCountry} onClose={leave} />
      ) : signupMode === null && europeSignupFlag() ? (
        <OnboardingShell onClose={leave}>
          <div role="status" aria-label="Loading" className="flex justify-center py-24">
            <Spinner className="h-6 w-6 text-slate-300" />
          </div>
        </OnboardingShell>
      ) : (
        <CreateCitizen
          selectedChain={selectedChain}
          onClose={leave}
          freeMintProp={freeMint && !isPrivate}
          inviteToken={isPrivate ? undefined : inviteToken}
          isPrivate={isPrivate}
          statedCountry={statedCountry}
          inviteUnavailable={isPrivate && (freeMint || Boolean(inviteToken))}
          priceEth={displayedPriceEth}
          priceUsd={displayedPriceUsd}
          holdPayment={signupMode === null}
        />
      )}
    </>
  )
}

export const getStaticProps: GetStaticProps<CitizenPageProps> = async () => {
  const { readPublicYearlyUsd } = await import('@/lib/subscription/readPublicYearUsd')
  const yearly = await readPublicYearlyUsd()
  return {
    props: {
      citizenYearUsd: yearly.citizenYearUsd,
      citizenYearEth: yearly.citizenYearEth,
    },
    revalidate: 60,
  }
}
