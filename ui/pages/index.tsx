import { DEPLOYED_ORIGIN } from 'const/config'
import { HOME_FILM_UPLOAD_DATE, HOME_FILM_VIMEO_ID, homeFilm } from 'const/homePageContent'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useContext, useEffect } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { withFreeMonth } from '@/lib/citizen/freeMonth'
import useCitizenOffer from '@/lib/citizen/useCitizenOffer'
import { type HomeRaceData, readHomeRaces } from '@/lib/home/readHomeRaces'
import { FALLBACK_CITIZEN_YEAR_USD } from '@/lib/subscription/publicYearPrice'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import Benefits from '../components/home/citizen/Benefits'
import CitizenHero from '../components/home/citizen/CitizenHero'
import styles from '../components/home/citizen/CitizenHome.module.css'
import CloseSection from '../components/home/citizen/CloseSection'
import FrankSection from '../components/home/citizen/FrankSection'
import HomeFaq from '../components/home/citizen/HomeFaq'
import MoonBaseGame from '../components/home/citizen/MoonBaseGame'
import OfferSection from '../components/home/citizen/OfferSection'
import PerksIndex from '../components/home/citizen/PerksIndex'
import ProofSection from '../components/home/citizen/ProofSection'
import { ExpandedFooter } from '../components/layout/ExpandedFooter'
import WebsiteHead from '../components/layout/Head'

// Hidden reveal states and the opening film only apply once this runs, so the
// page reads complete without JS and under reduced motion.
const MOTION_FLAG_SCRIPT =
  "try{if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){document.documentElement.classList.add('ch-motion')}}catch(e){}"

// Same flag as MOTION_FLAG_SCRIPT, for client-side navigations to the homepage.
function applyMotionFlag() {
  if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    document.documentElement.classList.add('ch-motion')
  }
}

type HomeProps = {
  citizenYearUsd: number
  races: HomeRaceData[]
}

export default function Home({ citizenYearUsd, races }: HomeProps) {
  const router = useRouter()
  const { citizen, isLoading } = useContext(CitizenContext)
  const offer = withFreeMonth(useCitizenOffer(citizenYearUsd))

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
        title="The Space Program You Can Join"
        description="Become a MoonDAO Citizen and help build a permanent home on the Moon. Get your space project funded, get paid for your work and compete for seats to space."
      />
      <div className={styles.root}>
        <CitizenHero offer={offer} />
        <ProofSection />
        <Benefits yearUsd={offer.yearUsd} />
        <FrankSection />
        <MoonBaseGame races={races} />
        <PerksIndex />
        <OfferSection offer={offer} />
        <HomeFaq />
        <CloseSection offer={offer} />
        <ExpandedFooter
          hasCallToAction={false}
          darkBackground={true}
          isFullwidth={true}
          showHorizon={false}
        />
      </div>
    </>
  )
}

export async function getStaticProps() {
  let citizenYearUsd = FALLBACK_CITIZEN_YEAR_USD
  try {
    citizenYearUsd = (await readPublicYearlyUsd()).citizenYearUsd
  } catch (error) {
    console.error('Homepage citizen price unavailable', error)
  }

  let races: HomeRaceData[] = []
  try {
    races = await readHomeRaces()
  } catch (error) {
    console.error('Homepage races unavailable', error)
  }

  return {
    props: { citizenYearUsd, races },
    revalidate: 300,
  }
}
