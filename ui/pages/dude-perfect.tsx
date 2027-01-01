import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import { testimonials } from 'const/joinPageContent'
import dynamic from 'next/dynamic'
import { getContract, readContract } from 'thirdweb'
import useCitizenOffer from '@/lib/citizen/useCitizenOffer'
import { resolveCitizenCount } from '@/lib/stats/publicFigures'
import { yearQuote, type YearQuote } from '@/lib/subscription/publicYearPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import DudePerfectHero from '../components/dude-perfect/DudePerfectHero'
import StickyCitizenBar from '../components/dude-perfect/StickyCitizenBar'
import styles from '../components/home/citizen/CitizenHome.module.css'
import PrintHead from '../components/home/citizen/PrintHead'
import c from '../components/join/Campaign.module.css'
import type { JoinReason } from '../components/join/WhyJoinSection'
import { ExpandedFooter } from '../components/layout/ExpandedFooter'
import WebsiteHead from '../components/layout/Head'
import { SectionSkeleton } from '../components/layout/SkeletonLoader'

const DudePerfectStory = dynamic(() => import('../components/dude-perfect/DudePerfectStory'), {
  loading: () => <SectionSkeleton />,
})
const WhatIsMoonDAO = dynamic(
  () => import('../components/dude-perfect/DudePerfectStory').then((m) => m.WhatIsMoonDAO),
  { loading: () => <SectionSkeleton /> }
)
const WhyJoinSection = dynamic(() => import('../components/join/WhyJoinSection'), {
  loading: () => <SectionSkeleton />,
})
const HowItWorks = dynamic(
  () => import('../components/dude-perfect/DudePerfectOffer').then((m) => m.HowItWorks),
  { loading: () => <SectionSkeleton /> }
)
const TestimonialsCarousel = dynamic(() => import('../components/join/TestimonialsCarousel'), {
  loading: () => <SectionSkeleton />,
})
const VoicesSection = dynamic(() => import('../components/home/landing/VoicesSection'), {
  loading: () => <SectionSkeleton />,
})
const OfferSection = dynamic(
  () => import('../components/dude-perfect/DudePerfectOffer').then((m) => m.OfferSection),
  { loading: () => <SectionSkeleton /> }
)
const StayInTheLoop = dynamic(() =>
  import('../components/dude-perfect/DudePerfectOffer').then((m) => m.StayInTheLoop)
)
const DudePerfectFAQ = dynamic(() => import('../components/dude-perfect/DudePerfectFAQ'), {
  loading: () => <SectionSkeleton />,
})
const DudePerfectFinalCTA = dynamic(
  () => import('../components/dude-perfect/DudePerfectFinalCTA'),
  { loading: () => <SectionSkeleton /> }
)

// Real citizen portraits come from the /join build; here only the astronaut has one on hand.
const pageTestimonials = testimonials.map((t) => ({
  ...t,
  image: t.name === 'Eiman' ? '/assets/astronaut-eiman.png' : null,
}))

const REASONS: JoinReason[] = [
  {
    header: 'Pitch your project',
    paragraph:
      'Share your idea and request funding through a proposal. Projects need approval. Membership does not guarantee a grant.',
  },
  {
    header: 'Explore the jobs board',
    paragraph:
      'Anyone can browse open roles. Citizens can see application details when a team is hiring. Each team decides whom to hire.',
  },
  {
    header: 'Submit your work for review',
    paragraph:
      'Share your contributions for community review in the quarterly rewards process. Rewards depend on that review.',
  },
  {
    header: 'Apply for flights and training',
    paragraph:
      'Citizens are eligible to apply when Zero-G flights, training and spaceflights open.',
  },
  {
    header: 'Have a say',
    paragraph:
      'Follow proposals and join the discussion. Locking MOONEY gives you vMOONEY voting power. Buying MOONEY alone does not.',
  },
  {
    header: 'Meet people who work on space',
    paragraph:
      'Find friends and collaborators across the space industry, from founders to astronauts.',
  },
]

type DudePerfectProps = {
  citizenQuote?: YearQuote
  citizenCount?: number | null
}

export default function DudePerfect({ citizenQuote, citizenCount = null }: DudePerfectProps) {
  const offer = useCitizenOffer(citizenQuote)

  const title = 'We Sent Dude Perfect to Space. Become a MoonDAO Citizen.'
  const description =
    'Launching Coby Cotton to space was only the beginning. Become a MoonDAO citizen to fund space projects, vote on missions, earn rewards, and help build a lunar settlement.'
  const image = '/assets/dp-og.jpg'
  const keywords =
    'MoonDAO Dude Perfect, Dude Perfect, Coby Cotton, Blue Origin, astronaut, MoonDAO citizen, become a citizen'

  return (
    <>
      <PrintHead />
      <WebsiteHead
        title={title}
        description={description}
        image={image}
        keywords={keywords}
        robots="index, follow, max-image-preview:large"
      />
      <div className={`${styles.root} ${c.page}`}>
        <DudePerfectHero offer={offer} citizenCount={resolveCitizenCount(citizenCount)} />
        <DudePerfectStory />
        <WhatIsMoonDAO />
        <WhyJoinSection
          title="What you can do as a Citizen"
          pillars={REASONS}
          className={c.fromDusk}
        />
        <TestimonialsCarousel testimonials={pageTestimonials} />
        <VoicesSection />
        <HowItWorks />
        <OfferSection offer={offer} />
        <StayInTheLoop />
        <DudePerfectFAQ offer={offer} />
        <DudePerfectFinalCTA offer={offer} />
        <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
        <StickyCitizenBar offer={offer} />
      </div>
    </>
  )
}

async function readCitizenSupply(): Promise<number | null> {
  const chain = DEFAULT_CHAIN_V5
  const address = CITIZEN_ADDRESSES[getChainSlug(chain)]
  if (!address) return null
  try {
    const CitizenABI = (await import('const/abis/Citizen.json')).default
    const supply = await readContract({
      contract: getContract({ client: serverClient, address, chain, abi: CitizenABI as any }),
      method: 'totalSupply' as string,
      params: [],
    })
    const count = Number((supply as any)?.toString?.() ?? supply)
    return Number.isFinite(count) && count > 0 ? count : null
  } catch (error) {
    console.error('Error reading citizen totalSupply:', error)
    return null
  }
}

export async function getStaticProps() {
  const { readPublicYearlyUsd } = await import('@/lib/subscription/readPublicYearUsd')
  const [yearly, citizenCount] = await Promise.all([readPublicYearlyUsd(), readCitizenSupply()])

  return {
    props: {
      citizenQuote: yearQuote(yearly.citizenYearEth, yearly.ethUsd),
      citizenCount,
    },
    revalidate: 300,
  }
}
