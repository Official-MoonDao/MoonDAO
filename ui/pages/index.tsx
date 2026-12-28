import { DEPLOYED_ORIGIN } from 'const/config'
import { HOME_FILM_UPLOAD_DATE, HOME_FILM_VIMEO_ID, homeFilm } from 'const/homePageContent'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useContext, useEffect } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import useCitizenOffer, { type CitizenYearQuote } from '@/lib/citizen/useCitizenOffer'
import { VERIFIED_TOTALS, type HomeTotals } from '@/lib/home/homeTotals'
import { openPitchDeadline } from '@/lib/home/pitchDeadline'
import { readCitizenYearPrice } from '@/lib/home/readCitizenYearPrice'
import { readHomeTotals } from '@/lib/home/readHomeTotals'
import { readRaceStanding, type RaceStanding } from '@/lib/home/readRaceStanding'
import { readTrainingSaving } from '@/lib/home/readTrainingSaving'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import Benefits from '../components/home/citizen/Benefits'
import CitizenHero from '../components/home/citizen/CitizenHero'
import styles from '../components/home/citizen/CitizenHome.module.css'
import CloseSection from '../components/home/citizen/CloseSection'
import FlightRecord from '../components/home/citizen/FlightRecord'
import FrankSection from '../components/home/citizen/FrankSection'
import HomeFaq from '../components/home/citizen/HomeFaq'
import JoinBar from '../components/home/citizen/JoinBar'
import MoonBase from '../components/home/citizen/MoonBase'
import MoonBaseGame from '../components/home/citizen/MoonBaseGame'
import OfferSection from '../components/home/citizen/OfferSection'
import PressStrip from '../components/home/citizen/PressStrip'
import PrintHead from '../components/home/citizen/PrintHead'
import TeamSection from '../components/home/citizen/TeamSection'
import TownHallSection from '../components/home/citizen/TownHallSection'
import VoicesSection from '../components/home/citizen/VoicesSection'
import WhyDao from '../components/home/citizen/WhyDao'
import { ExpandedFooter } from '../components/layout/ExpandedFooter'
import WebsiteHead from '../components/layout/Head'

type HomeProps = {
  citizenYearUsd: number
  citizenQuote: CitizenYearQuote
  totals: HomeTotals
  standing: RaceStanding
  pitchDeadline: string | null
  trainingSaving: number | null
}

export default function Home({
  citizenYearUsd,
  citizenQuote,
  totals,
  standing,
  pitchDeadline,
  trainingSaving,
}: HomeProps) {
  const router = useRouter()
  const { citizen, isLoading } = useContext(CitizenContext)
  const offer = useCitizenOffer(citizenYearUsd, citizenQuote)

  useEffect(() => {
    if (!isLoading && citizen) {
      router.push('/dashboard')
    }
  }, [citizen, isLoading, router])

  if (citizen) {
    return null
  }

  return (
    <>
      <PrintHead />
      <Head>
        {HOME_FILM_VIMEO_ID && (
          <script
            type="application/ld+json"
            key="home-film-jsonld"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd({
                '@context': 'https://schema.org',
                '@type': 'VideoObject',
                name: homeFilm.name,
                description: homeFilm.description,
                thumbnailUrl: `${DEPLOYED_ORIGIN}${homeFilm.poster}`,
                ...(HOME_FILM_UPLOAD_DATE && { uploadDate: HOME_FILM_UPLOAD_DATE }),
                duration: homeFilm.duration,
                embedUrl: `https://player.vimeo.com/video/${HOME_FILM_VIMEO_ID}`,
              }),
            }}
          />
        )}
      </Head>
      <WebsiteHead
        title="Your First Step to the Moon"
        description="Become a MoonDAO Citizen and help humanity make a permanent home on the Moon. Get your space project funded, get paid for your work and compete for seats to space."
      />
      <div className={styles.root}>
        <CitizenHero offer={offer} />
        <PressStrip />
        <MoonBase />
        <FlightRecord offer={offer} totals={totals} />
        <FrankSection offer={offer} citizenCount={totals.citizens} />
        <Benefits offer={offer} pitchDeadline={pitchDeadline} />
        <TownHallSection />
        <VoicesSection />
        <MoonBaseGame standing={standing} />
        <OfferSection offer={offer} pitchDeadline={pitchDeadline} trainingSaving={trainingSaving} />
        <WhyDao />
        <TeamSection />
        <HomeFaq />
        <CloseSection offer={offer} citizenCount={totals.citizens} />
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
  const priceRead = readCitizenYearPrice()
  const totalsRead = readHomeTotals().catch(() => VERIFIED_TOTALS)
  const standingRead = readRaceStanding().catch(
    (): RaceStanding => ({ contenders: [], leaders: null })
  )
  const savingRead = readTrainingSaving().catch(() => null)

  return {
    props: {
      ...(await priceRead),
      totals: await totalsRead,
      standing: await standingRead,
      pitchDeadline: openPitchDeadline(),
      trainingSaving: await savingRead,
    },
    revalidate: 300,
  }
}
