import { DEPLOYED_ORIGIN } from 'const/config'
import { HOME_FILM_UPLOAD_DATE, HOME_FILM_VIMEO_ID, homeFilm } from 'const/homePageContent'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useContext, useEffect } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import useCitizenOffer, { type CitizenYearQuote } from '@/lib/citizen/useCitizenOffer'
import { VERIFIED_TOTALS, type HomeTotals } from '@/lib/home/homeTotals'
import { openPitchDeadline } from '@/lib/home/pitchDeadline'
import { readHomeTotals } from '@/lib/home/readHomeTotals'
import { readRaceStanding, type RaceStanding } from '@/lib/home/readRaceStanding'
import { readTrainingSaving } from '@/lib/home/readTrainingSaving'
import { FALLBACK_CITIZEN_YEAR_USD, quotedYearUsd } from '@/lib/subscription/publicYearPrice'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'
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
import NewsletterStrip from '../components/home/citizen/NewsletterStrip'
import OfferSection from '../components/home/citizen/OfferSection'
import PressStrip from '../components/home/citizen/PressStrip'
import TeamSection from '../components/home/citizen/TeamSection'
import TownHallSection from '../components/home/citizen/TownHallSection'
import VoicesSection from '../components/home/citizen/VoicesSection'
import WhyDao from '../components/home/citizen/WhyDao'
import { ExpandedFooter } from '../components/layout/ExpandedFooter'
import WebsiteHead from '../components/layout/Head'

// Hidden reveal states only apply once this runs, so the page reads complete
// without JS and under reduced motion.
const MOTION_FLAG_SCRIPT =
  "try{if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){document.documentElement.classList.add('ch-motion')}}catch(e){}"

// Same flag as MOTION_FLAG_SCRIPT, for client-side navigations to the homepage.
function applyMotionFlag() {
  if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
  document.documentElement.classList.add('ch-motion')
}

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

  useEffect(() => {
    applyMotionFlag()
  }, [])

  if (citizen) {
    return null
  }

  return (
    <>
      <Head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_FLAG_SCRIPT }} />
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href="/fonts/citizen-home/BricolageGrotesque-Variable.woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          href="/fonts/citizen-home/InstrumentSans-Variable.woff2"
          crossOrigin="anonymous"
        />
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
        description="Become a MoonDAO Citizen and help build a permanent home on the Moon. Get your space project funded, get paid for your work and compete for seats to space."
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
        <NewsletterStrip />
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
  let citizenYearUsd = FALLBACK_CITIZEN_YEAR_USD
  let citizenQuote: CitizenYearQuote = { yearEth: null, yearUsd: null }
  const totalsRead = readHomeTotals().catch(() => VERIFIED_TOTALS)
  const standingRead = readRaceStanding().catch(
    (): RaceStanding => ({ contenders: [], leaders: null })
  )
  const savingRead = readTrainingSaving().catch(() => null)
  try {
    const yearly = await readPublicYearlyUsd()
    citizenYearUsd = yearly.citizenYearUsd
    citizenQuote = {
      yearEth: yearly.citizenYearEth,
      yearUsd: quotedYearUsd(yearly.citizenYearEth, yearly.ethUsd),
    }
  } catch (error) {
    console.error('Homepage citizen price unavailable', error)
  }

  return {
    props: {
      citizenYearUsd,
      citizenQuote,
      totals: await totalsRead,
      standing: await standingRead,
      pitchDeadline: openPitchDeadline(),
      trainingSaving: await savingRead,
    },
    revalidate: 300,
  }
}
