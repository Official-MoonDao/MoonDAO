import { COUNTRY_COUNT } from 'const/citizenHomeContent'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { testimonials as testimonialsContent } from 'const/joinPageContent'
import type { TestimonialWithPhoto } from 'const/joinPageContent'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useEffect, useRef } from 'react'
import { trackCitizenshipLandingView } from '@/lib/analytics/ga4'
import { pixelViewContent } from '@/lib/analytics/metaPixel'
import useCitizenOffer from '@/lib/citizen/useCitizenOffer'
import { loadJoinSocialProof, readCitizenCount } from '@/lib/join/socialProof'
import { yearQuote, type YearQuote } from '@/lib/subscription/publicYearPrice'
import CampaignFooter from '@/components/citizenship/CampaignFooter'
import CitizenOfferCard from '@/components/citizenship/CitizenOfferCard'
import FrankSeat from '@/components/citizenship/FrankSeat'
import SeatHero, { SEAT_TERMS_HREF } from '@/components/citizenship/SeatHero'
import SeatStory from '@/components/citizenship/SeatStory'
import StickyJoinBar from '@/components/citizenship/StickyJoinBar'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import PrintHead from '@/components/home/citizen/PrintHead'
import { yearPrice } from '@/components/home/citizen/yearPrice'
import c from '@/components/join/Campaign.module.css'
import CampaignQuestions from '@/components/join/CampaignQuestions'
import CampaignSteps from '@/components/join/CampaignSteps'
import type { FeaturedCitizen } from '@/components/join/FeaturedCitizensMarquee'
import type { FeaturedTeam } from '@/components/join/FeaturedTeamsMarquee'
import JoinHero from '@/components/join/JoinHero'
import type { JoinReason } from '@/components/join/WhyJoinSection'
import Head from '@/components/layout/Head'
import { SectionSkeleton } from '@/components/layout/SkeletonLoader'

const FeaturedCitizensMarquee = dynamic(() => import('@/components/join/FeaturedCitizensMarquee'), {
  loading: () => <SectionSkeleton minHeight="min-h-[300px]" />,
})
const FeaturedTeamsMarquee = dynamic(() => import('@/components/join/FeaturedTeamsMarquee'), {
  loading: () => <SectionSkeleton minHeight="min-h-[300px]" />,
})
const WhyJoinSection = dynamic(() => import('@/components/join/WhyJoinSection'), {
  loading: () => <SectionSkeleton />,
})
const TestimonialsCarousel = dynamic(() => import('@/components/join/TestimonialsCarousel'), {
  loading: () => <SectionSkeleton />,
})
const InlineJoinCTA = dynamic(() => import('@/components/join/InlineJoinCTA'), {
  loading: () => <SectionSkeleton minHeight="min-h-[200px]" />,
})

/**
 * Landing page for paid campaigns. One action: every button and card goes to
 * checkout, and there is no site navigation (see the chromeless list in
 * components/layout/Layout.tsx). Not indexed. Each ad angle is its own static
 * page (/citizenship, /citizenship/decide, /citizenship/people,
 * /citizenship/seat) so the hero repeats the ad's hook with no flash or hidden
 * headline. The seat angle also reorders the page around the open seat beside
 * Frank White: proof, the offer and the steps come first.
 */
const JOIN_HREF = '/citizen'

const HEADLINES: Record<string, { title: string; sub: string; eyebrow?: string }> = {
  default: {
    title: "Help decide what's next in space",
    sub: 'Join astronauts, scientists, and space builders as a MoonDAO Citizen. Pitch your space project for funding, compete to fly with Frank White, and access training and spaceflight opportunities.',
  },
  decide: {
    title: 'Who decides what we build on the Moon?',
    sub: 'Join space builders discussing which projects to fund. Voting power comes from locking MOONEY.',
  },
  people: {
    title: "Space isn't a spectator sport",
    sub: 'Join astronauts, scientists, and space builders as a MoonDAO Citizen. Pitch your space project for funding, compete to fly with Frank White, and access training and spaceflight opportunities.',
  },
  // Lands the Instagram "open seat" video ad. Copy pending approval.
  seat: {
    eyebrow: 'We sent 2 people to space.',
    title: 'The next seat is open.',
    sub: 'There is a seat to the stratosphere beside Frank White, author of The Overview Effect. It goes to a Citizen, chosen by the community.',
  },
}

const SEAT_ANGLE = 'seat'

const PILLARS: JoinReason[] = [
  {
    header: 'Training and spaceflight opportunities',
    paragraph:
      'MoonDAO has sent two Citizens to space, and members have flown Zero-G and traveled to launches. Citizens are eligible to apply when new opportunities open.',
  },
  {
    header: 'Pitch your space project',
    paragraph:
      'Request funding through a proposal. Projects need approval, and membership does not guarantee a grant.',
  },
  {
    header: 'Compete to fly with Frank',
    paragraph:
      'Citizens can enter the competition for a seat beside Frank White, author of The Overview Effect.',
  },
  {
    header: 'Vote on what gets funded',
    paragraph: 'Lock MOONEY for vMOONEY voting power. Membership alone does not grant a vote.',
  },
  {
    header: 'Explore open roles',
    paragraph:
      'Anyone can browse the jobs board. Citizens can see application details for open roles. Teams decide whom to hire.',
  },
  {
    header: 'Meet the people building space',
    paragraph:
      'Connect with astronauts, scientists, founders, and teams across the space industry.',
  },
]

const FRANK_PILLAR_HEADER = 'Compete to fly with Frank'
// Same pillars with the Fly with Frank one first.
const SEAT_PILLARS: JoinReason[] = [
  ...PILLARS.filter((pillar) => pillar.header === FRANK_PILLAR_HEADER),
  ...PILLARS.filter((pillar) => pillar.header !== FRANK_PILLAR_HEADER),
]

const OFFER_BENEFITS = [
  'Eligible for training and spaceflight opportunities',
  'Submit proposals for funding review',
  'Enter the competition to fly with Frank',
  'Join discussions about proposals',
  'See how to apply for open roles',
]

const STEPS = [
  {
    title: 'Create your Citizen profile',
    body: 'Add a short bio and an optional photo so the network can find you.',
  },
  {
    title: 'Review and pay',
    body: 'One payment covers 12 months. It never renews on its own.',
  },
  {
    title: 'Get involved',
    body: 'Discuss proposals, apply for open roles, and hear about new opportunities.',
  },
]

const FAQ = [
  {
    question: 'What is MoonDAO?',
    answer:
      'A global space organization whose network includes astronauts, scientists, and teams across the space industry.',
  },
  {
    question: 'Will I go to space?',
    answer:
      'Citizenship does not include a flight. It makes you eligible to apply for training and spaceflight opportunities when they open. MoonDAO has sent two Citizens to space so far.',
  },
  {
    question: 'What do I get this year?',
    answer:
      'Twelve months of Citizenship. You can pitch projects, see application details for open roles, and apply for available training and spaceflight opportunities. Voting requires locked MOONEY.',
  },
  {
    question: 'How do I get my project funded?',
    answer:
      'Submit a proposal describing your project and what it needs. Funding depends on review and approval.',
  },
  {
    question: 'What is Fly with Frank?',
    answer:
      'Frank White, author of The Overview Effect, is flying with MoonDAO, and the community is working to send a Citizen with him. Citizenship is required to enter the competition for that seat.',
  },
  {
    question: 'Does it renew automatically?',
    answer: 'No. Citizenship lasts 12 months, and you can choose to renew when it ends.',
  },
  {
    question: 'Can I join from outside the United States?',
    answer: `Yes. Citizens live in ${COUNTRY_COUNT} countries. Citizenship is not yet available in the European Union or the United Kingdom.`,
  },
]

const FRANK_BENEFIT = 'Enter the competition to fly with Frank'
const SEAT_OFFER_BENEFITS = [
  FRANK_BENEFIT,
  ...OFFER_BENEFITS.filter((benefit) => benefit !== FRANK_BENEFIT),
]

// Answers come from the Overview Effect Flight update and terms, and from the
// questions above. The flight provider is not named on this page.
const SEAT_FAQ = [
  {
    question: 'Does joining get me the seat?',
    answer:
      'No. Citizenship does not include a flight. It lets you enter the selection, and the community decides who flies. The flight goes to the stratosphere, below the usual boundary of space.',
  },
  {
    question: 'Who can enter the selection?',
    answer:
      "Any MoonDAO Citizen who is 18 or older, has not been to space, holds a valid passport and can travel to the launch site, and can pass the flight provider's health requirements at flight time. Candidates who reach Round 2 complete an identity check. Frank White and members of MoonDAO's Executive Branch cannot enter.",
  },
  {
    question: 'How is the person chosen?',
    answer:
      "In four rounds, set out in the Overview Effect Flight Terms. In Round 1, people who have funded the mission back a candidate on the leaderboard, and the 25 with the most support advance. In Round 2, candidates write an essay and the top 10 advance. In Round 3, a committee of astronauts reviews each candidate's video and the top 5 advance. In Round 4, the MoonDAO community votes to choose who flies beside Frank. That vote requires locked MOONEY. No round is decided by chance.",
  },
  {
    question: 'What does being a Citizen include?',
    answer:
      'Twelve months of Citizenship. You can enter the selection for the seat beside Frank, pitch projects, see application details for open roles, and apply for available training and spaceflight opportunities. Voting requires locked MOONEY.',
  },
  // The seat-specific answers above replace these two.
  ...FAQ.filter(
    (faq) => !['Will I go to space?', 'What do I get this year?'].includes(faq.question)
  ),
]

type CitizenshipProps = {
  angle: string
  citizenCount: number | null
  citizenQuote?: YearQuote
  featuredCitizens?: FeaturedCitizen[]
  featuredTeams?: FeaturedTeam[]
  testimonials?: TestimonialWithPhoto[]
}

export default function Citizenship({
  angle = 'default',
  citizenCount = null,
  citizenQuote,
  featuredCitizens = [],
  featuredTeams = [],
  testimonials = testimonialsContent,
}: CitizenshipProps) {
  const headline = HEADLINES[angle] || HEADLINES.default
  const isSeat = angle === SEAT_ANGLE

  const offer = useCitizenOffer(citizenQuote)
  const price = yearPrice(offer)

  const heroRef = useRef<HTMLDivElement>(null)
  const offerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    pixelViewContent('Citizenship landing')
    trackCitizenshipLandingView(angle)
  }, [angle])

  const offerCard = (
    <CitizenOfferCard
      ref={offerRef}
      price={price}
      cardCheckoutLive={offer.cardCheckoutLive}
      href={JOIN_HREF}
      benefits={isSeat ? SEAT_OFFER_BENEFITS : OFFER_BENEFITS}
      art={
        isSeat ? '/assets/citizenship-seat/rainbow.webp' : '/assets/home-print/rainbow-dusk.webp'
      }
    />
  )

  return (
    <div id="citizenship-container" data-cta-angle={angle} className={`${styles.root} ${c.page}`}>
      <PrintHead />
      <Head
        title="Become a MoonDAO Citizen"
        description="Join astronauts, scientists, and space builders. Pitch projects and explore training and spaceflight opportunities."
        robots="noindex, nofollow"
      />

      <div ref={heroRef}>
        {isSeat ? (
          <SeatHero
            eyebrow={headline.eyebrow ?? ''}
            title={headline.title}
            subtitle={headline.sub}
            price={price}
            href={JOIN_HREF}
          />
        ) : (
          <JoinHero
            citizenCount={citizenCount}
            citizenPrice={price}
            eyebrow={
              <Image
                src="/Original_White.png"
                alt="MoonDAO"
                width={1232}
                height={345}
                priority
                sizes="144px"
                className={c.logo}
              />
            }
            title={headline.title}
            subtitle={headline.sub}
            includesMooney={offer.cardCheckoutLive}
          />
        )}
      </div>

      {isSeat ? (
        <>
          <SeatStory href={JOIN_HREF} />
          {offerCard}
        </>
      ) : (
        <>
          <FeaturedCitizensMarquee
            citizens={featuredCitizens}
            cardHref={JOIN_HREF}
            ctaLocation="paid_landing_citizens"
          />
          <FeaturedTeamsMarquee
            teams={featuredTeams}
            cardHref={JOIN_HREF}
            ctaLocation="paid_landing_teams"
          />
          <FrankSeat href={JOIN_HREF} />
        </>
      )}

      <WhyJoinSection
        title="What you can do as a Citizen"
        pillars={isSeat ? SEAT_PILLARS : PILLARS}
        className={isSeat ? c.night : c.fromDusk}
      />

      <TestimonialsCarousel testimonials={testimonials} />

      {!isSeat && (
        <>
          <CampaignSteps title="Three steps to Citizenship" steps={STEPS} />
          {offerCard}
        </>
      )}

      <CampaignQuestions
        title="Before you join"
        faqs={isSeat ? SEAT_FAQ : FAQ}
        className={isSeat ? c.fromViolet : c.night}
      />

      <InlineJoinCTA
        headline="Ready to become a Citizen?"
        subtext={`${price}. No automatic renewal.`}
        ctaLocation="paid_landing_inline"
      />

      <CampaignFooter
        terms={
          isSeat ? { href: SEAT_TERMS_HREF, label: 'Overview Effect Flight Terms' } : undefined
        }
      />

      <StickyJoinBar
        price={price}
        note="Never renews on its own"
        href={JOIN_HREF}
        showAfter={heroRef}
        hideWhile={offerRef}
      />
    </div>
  )
}

export async function getStaticPaths() {
  return {
    paths: Object.keys(HEADLINES).map((angle) => ({
      params: { angle: angle === 'default' ? [] : [angle] },
    })),
    fallback: false,
  }
}

export async function getStaticProps({ params }: { params: { angle?: string[] } }) {
  const angle = params?.angle?.[0] || 'default'
  const { readPublicYearlyUsd } = await import('@/lib/subscription/readPublicYearUsd')
  const [citizenCount, yearly, socialProof] = await Promise.all([
    readCitizenCount(DEFAULT_CHAIN_V5),
    readPublicYearlyUsd(),
    loadJoinSocialProof(DEFAULT_CHAIN_V5),
  ])
  return {
    props: {
      angle,
      citizenCount,
      citizenQuote: yearQuote(yearly.citizenYearEth, yearly.ethUsd),
      featuredCitizens: socialProof.featuredCitizens,
      featuredTeams: socialProof.featuredTeams,
      testimonials: socialProof.testimonials,
    },
    revalidate: 60,
  }
}
