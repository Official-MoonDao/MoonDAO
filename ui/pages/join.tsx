import { DEFAULT_CHAIN_V5, DEPLOYED_ORIGIN } from 'const/config'
import { JOIN_FAQ, PEOPLE_TO_MEET } from 'const/joinBenefits'
import { JOIN_FILM_UPLOAD_DATE, JOIN_FILM_VIMEO_ID, joinFilm } from 'const/joinPageContent'
import NextHead from 'next/head'
import { useRouter } from 'next/router'
import { useContext, useEffect } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import useCitizenOffer, { type CitizenYearQuote } from '@/lib/citizen/useCitizenOffer'
import { VERIFIED_TOTALS } from '@/lib/home/homeTotals'
import type { OpenRole } from '@/lib/home/openRoles'
import { openPitchDeadline } from '@/lib/home/pitchDeadline'
import { readCitizenYearPrice } from '@/lib/home/readCitizenYearPrice'
import { readOpenRoles } from '@/lib/home/readOpenRoles'
import { readTrainingSaving } from '@/lib/home/readTrainingSaving'
import { loadJoinSocialProof, readCitizenCount } from '@/lib/join/socialProof'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import { FundingBlock, RewardsBlock } from '@/components/home/citizen/Benefits'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import FrankSection from '@/components/home/citizen/FrankSection'
import HomeFaq from '@/components/home/citizen/HomeFaq'
import JoinBar from '@/components/home/citizen/JoinBar'
import OfferSection from '@/components/home/citizen/OfferSection'
import PrintHead from '@/components/home/citizen/PrintHead'
import TeamSection from '@/components/home/citizen/TeamSection'
import VoicesSection from '@/components/home/citizen/VoicesSection'
import BenefitsHero from '@/components/join/BenefitsHero'
import j from '@/components/join/JoinPage.module.css'
import PeopleSection, { type Person } from '@/components/join/PeopleSection'
import WorkSection from '@/components/join/WorkSection'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import Head from '@/components/layout/Head'

type JoinProps = {
  citizenYearUsd: number
  citizenQuote: CitizenYearQuote
  citizenCount: number
  pitchDeadline: string | null
  trainingSaving: number | null
  roles: OpenRole[]
  people: Person[]
}

/** What a year as a Citizen gets you, for people deciding whether to join. */
export default function Join({
  citizenYearUsd,
  citizenQuote,
  citizenCount,
  pitchDeadline,
  trainingSaving,
  roles,
  people,
}: JoinProps) {
  const router = useRouter()
  const { citizen, isLoading } = useContext(CitizenContext)
  const offer = useCitizenOffer(citizenYearUsd, citizenQuote)

  useEffect(() => {
    if (!isLoading && citizen) router.replace('/dashboard')
  }, [citizen, isLoading, router])

  if (citizen) return null

  return (
    <section id="join-container" className="overflow-hidden bg-[#010208]">
      <Head
        title={'Join MoonDAO - Space Acceleration Network'}
        description={
          'Join the Space Acceleration Network - a global community funding and connecting the people working toward a permanent settlement on the Moon.'
        }
        image="https://ipfs.io/ipfs/QmbExwDgVoDYpThFaVRRxUkusHnXxMj3Go8DdWrXg1phxi"
      >
        <link rel="preload" as="image" href="/assets/NetworkHero.webp" />
        <link rel="preload" as="image" href="/assets/JoinImage.webp" />
        <link rel="preload" as="image" href="/assets/citizen-default.webp" />
        <link rel="preload" as="image" href="/assets/team_image.webp" />
        {JOIN_FILM_VIMEO_ID && (
          <script
            type="application/ld+json"
            key="join-film-jsonld"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd({
                '@context': 'https://schema.org',
                '@type': 'VideoObject',
                name: joinFilm.name,
                description: joinFilm.description,
                thumbnailUrl: `${DEPLOYED_ORIGIN}${joinFilm.poster}`,
                ...(JOIN_FILM_UPLOAD_DATE && { uploadDate: JOIN_FILM_UPLOAD_DATE }),
                duration: joinFilm.duration,
                embedUrl: `https://player.vimeo.com/video/${JOIN_FILM_VIMEO_ID}`,
              }),
            }}
          />
        </NextHead>
      )}
      <Head
        title="What You Get as a Citizen"
        description="Get paid for space work, pitch your project for funding, enter the selection to fly beside Frank White and apply for space jobs. One payment, 12 months."
        image="https://ipfs.io/ipfs/QmbExwDgVoDYpThFaVRRxUkusHnXxMj3Go8DdWrXg1phxi"
      />
      <div className={styles.root}>
        <BenefitsHero offer={offer} trainingSaving={trainingSaving} />
        <div className={`${styles.print} ${j.money}`} data-cta-location="benefits">
          <div className={styles.wrap}>
            <div id="paid" className={j.anchor}>
              <RewardsBlock offer={offer} />
            </div>
            <div id="pitch" className={j.anchor}>
              <FundingBlock ctaHref={offer.ctaHref} pitchDeadline={pitchDeadline} />
            </div>
          </div>
        </div>
        <div id="frank" className={j.anchor}>
          <FrankSection offer={offer} citizenCount={citizenCount} />
        </div>
        <WorkSection roles={roles} trainingSaving={trainingSaving} />
        <PeopleSection people={people} citizenCount={citizenCount} />
        <VoicesSection />
        <OfferSection offer={offer} pitchDeadline={pitchDeadline} trainingSaving={trainingSaving} />
        <TeamSection />
        <HomeFaq items={JOIN_FAQ} />
        <ExpandedFooter
          hasCallToAction={false}
          darkBackground={true}
          isFullwidth={true}
          followsClosing
        />
        <JoinBar offer={offer} />
      </div>
    </>
  )
}

export async function getStaticProps() {
  const chain = DEFAULT_CHAIN_V5
  const [price, citizenCount, trainingSaving, roles, proof] = await Promise.all([
    readCitizenYearPrice(),
    readCitizenCount(chain),
    readTrainingSaving().catch(() => null),
    readOpenRoles().catch((): OpenRole[] => []),
    loadJoinSocialProof(chain),
  ])

  const people = PEOPLE_TO_MEET.flatMap(({ id, name }): Person[] => {
    const citizen = proof.featuredCitizens.find((featured) => Number(featured.id) === id)
    if (!citizen?.image) return []
    return [
      {
        id: String(id),
        name: name ?? citizen.name,
        profileName: citizen.name,
        image: citizen.image,
        role: citizen.role,
      },
    ]
  })

  return {
    props: {
      ...price,
      citizenCount: citizenCount || VERIFIED_TOTALS.citizens,
      pitchDeadline: openPitchDeadline(),
      trainingSaving,
      roles,
      people,
    },
    revalidate: 300,
  }
}
