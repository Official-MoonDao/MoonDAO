import type { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import { useCallback, useContext, useState } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import useCitizenSignupMode from '@/lib/geo/useCitizenSignupMode'
import { useCitizenCheckoutLive, usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import {
  displayedYearUsd,
  FALLBACK_CITIZEN_YEAR_USD,
} from '@/lib/subscription/publicYearPrice'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Head from '@/components/layout/Head'
import { referrerFromToken } from '@/lib/citizen/referralTrial'
import CountryStep from '@/components/onboarding/CountryStep'
import CreateCitizen from '@/components/onboarding/CreateCitizen'
import RegionRestrictedNotice from '@/components/onboarding/RegionRestrictedNotice'
import SignupPrice from '@/components/onboarding/SignupPrice'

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
  const includesMooney = useCitizenCheckoutLive()

  const displayedPriceEth = livePriceEth ?? citizenYearEth ?? null
  const displayedPriceUsd = displayedYearUsd(
    livePriceUsd,
    citizenYearUsd,
    FALLBACK_CITIZEN_YEAR_USD
  )

  // EU/EEA visitors may browse the site but cannot permanently store personal
  // data on chain (GDPR), so they don't get the citizen creation flow. We only
  // gate on a *confirmed* restricted country here -- if the geo lookup errors
  // out (timeout, flaky connection, etc.) we let the visitor through rather
  // than assuming they're EU/EEA, since that previously misclassified
  // non-EU/EEA visitors (e.g. Russia, which is not in EU_EEA_COUNTRIES) whose
  // requests to /api/geo/country failed as "restricted" and blocked them from
  // a flow that was never meant to apply to them. The GDPR gate is still
  // enforced authoritatively server-side (see enforceRegionNotRestricted) at
  // mint/image-generation time regardless of this client-side check, so
  // actual EU/EEA visitors are never able to complete the flow even if their
  // geo lookup happens to error out here.
  //
  // With NEXT_PUBLIC_EUROPE_SIGNUP on, EU/EEA/UK visitors get the same flow with
  // their profile kept off-chain, and an unknown country is asked for instead.
  const [statedCountry, setStatedCountry] = useState<string | null>(null)
  const signupMode = useCitizenSignupMode(statedCountry)
  const isPrivate = signupMode === 'private'

  useChainDefault()

  // The /citizen route opens the citizen creation flow directly. The old
  // tier-selection card was an extra click, so every entry point now lands
  // straight in the wizard (sign-in is deferred until profile submit).
  const handleExitFlow = useCallback(
    (tier?: 'team' | 'citizen' | null) => {
      // The wizard calls this with a falsy value when the user closes it.
      if (!tier) {
        router.push('/')
      }
    },
    [router]
  )

  // A one-time magic-link invite (`?invite=<token>`) is verified server-side.
  // 100% off invites become a sponsored mint after that check. Partial
  // discounts stay paid, so the token alone must not mark the page as free.
  const inviteToken = typeof router.query.invite === 'string' ? router.query.invite : undefined
  const freeMint = router.query.freeMint === 'true'
  const hasInvite = !!inviteToken || freeMint
  const isReferral = referrerFromToken(inviteToken) !== null

  return (
    <>
      <Head
        title={'Become a Citizen'}
        description={
          'The Space Acceleration Network is a global startup society focused on building a permanent settlement on the Moon and beyond.'
        }
        image="https://ipfs.io/ipfs/QmUG1fcYnnzkhTFwSvMAy1gcFcq99VCk3Eps1L9g6qkt49"
      />
      {/* Wait until geo resolves so we never flash the creation flow to a
          restricted visitor. */}
      {signupMode === null ? null : signupMode === 'restricted' ? (
        <RegionRestrictedNotice type="citizen" />
      ) : signupMode === 'ask' ? (
        <CountryStep onSelect={setStatedCountry} />
      ) : (
        <CreateCitizen
          selectedChain={selectedChain}
          setSelectedTier={handleExitFlow}
          isPrivate={isPrivate}
          statedCountry={statedCountry}
          inviteUnavailable={isPrivate && hasInvite}
          freeMintProp={freeMint && !isPrivate}
          inviteToken={isPrivate ? undefined : inviteToken}
          priceEth={displayedPriceEth}
          priceUsd={displayedPriceUsd}
          priceDisclosure={
            <SignupPrice
              kind="citizen"
              priceEth={displayedPriceEth}
              priceUsd={displayedPriceUsd}
              includesMooney={includesMooney}
              hasInvite={hasInvite && !isPrivate}
              isReferral={isReferral && !isPrivate}
            />
          }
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
