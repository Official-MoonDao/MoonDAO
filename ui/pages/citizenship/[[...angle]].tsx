import { DEFAULT_CHAIN_V5 } from 'const/config'
import { annualPaymentTerms, testimonials as testimonialsContent } from 'const/joinPageContent'
import type { TestimonialWithPhoto, WhyJoinPillar } from 'const/joinPageContent'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { trackCitizenshipLandingView } from '@/lib/analytics/ga4'
import { pixelViewContent } from '@/lib/analytics/metaPixel'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { loadJoinSocialProof, readCitizenCount } from '@/lib/join/socialProof'
import { useCitizenCheckoutLive, usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import {
  displayedYearUsd,
  FALLBACK_CITIZEN_YEAR_USD,
  formatYearlyUsd,
} from '@/lib/subscription/publicYearPrice'
import CitizenOfferCard from '@/components/citizenship/CitizenOfferCard'
import PrintGrain from '@/components/citizenship/PrintGrain'
import SeatHero, { SEAT_TERMS_HREF } from '@/components/citizenship/SeatHero'
import SeatStory from '@/components/citizenship/SeatStory'
import StickyJoinBar from '@/components/citizenship/StickyJoinBar'
import CtaButton from '@/components/home/landing/CtaButton'
import Reveal from '@/components/home/landing/Reveal'
import SectionHeading from '@/components/home/landing/SectionHeading'
import type { FeaturedCitizen } from '@/components/join/FeaturedCitizensMarquee'
import type { FeaturedTeam } from '@/components/join/FeaturedTeamsMarquee'
import JoinHero from '@/components/join/JoinHero'
import AdaptiveImage from '@/components/layout/AdaptiveImage'
import FAQs from '@/components/layout/FAQs'
import Head from '@/components/layout/Head'
import { SectionSkeleton } from '@/components/layout/SkeletonLoader'

// Same sections and styling as /join, so a visitor from an ad sees the same
// MoonDAO they would find on the main site.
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

const PILLARS: WhyJoinPillar[] = [
  {
    icon: '/assets/icon-astronaut.svg',
    iconAlt: 'Spaceflight',
    header: 'Training and spaceflight opportunities',
    paragraph:
      'MoonDAO has sent two Citizens to space, and members have flown Zero-G and traveled to launches. Citizens are eligible to apply when new opportunities open.',
  },
  {
    icon: '/assets/icon-crowdfunding.svg',
    iconAlt: 'Funding',
    header: 'Pitch your space project',
    paragraph:
      'Request funding through a proposal. Projects need approval, and membership does not guarantee a grant.',
  },
  {
    icon: '/assets/icon-lander.svg',
    iconAlt: 'Fly with Frank',
    header: 'Compete to fly with Frank',
    paragraph:
      'Citizens can enter the competition for a seat beside Frank White, author of The Overview Effect.',
  },
  {
    icon: '/assets/icon-governance.svg',
    iconAlt: 'Voting',
    header: 'Vote on what gets funded',
    paragraph: 'Lock MOONEY for vMOONEY voting power. Membership alone does not grant a vote.',
  },
  {
    icon: '/assets/icon-job.svg',
    iconAlt: 'Jobs',
    header: 'Explore open roles',
    paragraph:
      'Anyone can browse the jobs board. Citizens can see application details for open roles. Teams decide whom to hire.',
  },
  {
    icon: '/assets/icon-globe.svg',
    iconAlt: 'Network',
    header: 'Meet the people building space',
    paragraph:
      'Connect with astronauts, scientists, founders, and teams across the space industry.',
  },
]

const FRANK_PILLAR_HEADER = 'Compete to fly with Frank'
// Same pillars with the Fly with Frank one first.
const SEAT_PILLARS: WhyJoinPillar[] = [
  ...PILLARS.filter((pillar) => pillar.header === FRANK_PILLAR_HEADER),
  ...PILLARS.filter((pillar) => pillar.header !== FRANK_PILLAR_HEADER),
]

const OFFER_BENEFITS = [
  'Eligible for training & spaceflight opportunities',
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
    body: annualPaymentTerms,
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
    answer:
      'Yes. MoonDAO has Citizens in over 38 countries. Citizenship is not yet available in the European Union or the United Kingdom.',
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

const SEAT_OFFER_BACKDROP = (
  <>
    <Image
      src="/assets/citizenship-seat/rainbow.webp"
      alt=""
      fill
      sizes="(min-width: 768px) 100vw, 250vw"
      className="object-cover object-[60%_50%]"
    />
    <div className="absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#070b34] via-[#070b34]/70 to-transparent" />
    <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#010208]" />
    <PrintGrain />
  </>
)

type CitizenshipProps = {
  angle: string
  citizenCount: number | null
  citizenYearUsd: number
  featuredCitizens?: FeaturedCitizen[]
  featuredTeams?: FeaturedTeam[]
  testimonials?: TestimonialWithPhoto[]
}

export default function Citizenship({
  angle = 'default',
  citizenCount = null,
  citizenYearUsd = FALLBACK_CITIZEN_YEAR_USD,
  featuredCitizens = [],
  featuredTeams = [],
  testimonials = testimonialsContent,
}: CitizenshipProps) {
  const headline = HEADLINES[angle] || HEADLINES.default
  const isSeat = angle === SEAT_ANGLE
  const frank = featuredCitizens.find((citizen) => /overview effect/i.test(citizen.role))

  const citizenPriceEth = usePublicYearEth('citizen')
  const cardCheckoutLive = useCitizenCheckoutLive()
  const { data: citizenUsdLive } = useETHPrice(
    citizenPriceEth != null && citizenPriceEth > 0 ? citizenPriceEth : 0,
    'ETH_TO_USD'
  )
  const citizenUsd = displayedYearUsd(citizenUsdLive, citizenYearUsd, FALLBACK_CITIZEN_YEAR_USD)
  const price = formatYearlyUsd(citizenUsd, FALLBACK_CITIZEN_YEAR_USD)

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
      cardCheckoutLive={cardCheckoutLive}
      href={JOIN_HREF}
      benefits={isSeat ? SEAT_OFFER_BENEFITS : OFFER_BENEFITS}
      backdrop={isSeat ? SEAT_OFFER_BACKDROP : undefined}
    />
  )

  return (
    <section
      id="citizenship-container"
      data-cta-angle={angle}
      className="overflow-hidden bg-[#010208] pb-20 md:pb-0"
    >
      <Head
        title="Become a MoonDAO Citizen"
        description="Join astronauts, scientists, and space builders. Pitch projects and explore training and spaceflight opportunities."
        robots="noindex, nofollow"
      >
        {!isSeat && <link rel="preload" as="image" href="/assets/NetworkHero.webp" />}
      </Head>

      <div ref={heroRef} className="relative">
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
                className="h-auto w-32 md:w-36"
              />
            }
            title={headline.title}
            subtitle={headline.sub}
            includesMooney={cardCheckoutLive}
          />
        )}
      </div>

      {isSeat && (
        <>
          <SeatStory href={JOIN_HREF} frank={frank} />
          {offerCard}
        </>
      )}

      {!isSeat && (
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

          <section
            data-cta-location="paid_landing_frank"
            className="relative overflow-hidden bg-[#010208] py-20 md:py-28"
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(249,185,92,0.12),transparent_60%)]" />
            <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center gap-10 px-6 text-center md:flex-row md:text-left">
              {frank?.image && (
                <Reveal className="shrink-0">
                  <div className="rounded-full bg-gradient-to-br from-[#F9B95C] to-[#743F72] p-[3px]">
                    <AdaptiveImage
                      src={frank.image}
                      alt={frank.name}
                      width={320}
                      height={320}
                      className="h-40 w-40 rounded-full object-cover md:h-52 md:w-52"
                    />
                  </div>
                </Reveal>
              )}
              <div className="flex flex-col items-center gap-5 md:items-start">
                <Reveal>
                  <span className="inline-flex items-center gap-3 font-RobotoMono text-[11px] uppercase tracking-[0.28em] text-moon-gold">
                    <span className="h-px w-6 bg-moon-gold/70" />
                    Fly with Frank
                  </span>
                </Reveal>
                <Reveal delay={0.1}>
                  <h2 className="font-heading text-2xl font-semibold leading-[1.15] text-white md:text-4xl">
                    Compete for the seat beside Frank White
                  </h2>
                </Reveal>
                <Reveal delay={0.15}>
                  <p className="max-w-xl text-base leading-relaxed text-white/70 md:text-lg">
                    Frank White, author of <em>The Overview Effect</em>, is flying with MoonDAO, and
                    the community is working to send a Citizen with him. Citizenship is required to
                    enter the competition for that seat.
                  </p>
                </Reveal>
                <Reveal delay={0.2}>
                  <CtaButton href={JOIN_HREF} variant="primary">
                    Become a Citizen
                  </CtaButton>
                </Reveal>
              </div>
            </div>
          </section>
        </>
      )}

      <WhyJoinSection
        eyebrow="What you get"
        title={
          <>
            More than a membership.{' '}
            <span className="bg-gradient-to-r from-[#7c8cff] to-[#22d3ee] bg-clip-text text-transparent">
              A place in space.
            </span>
          </>
        }
        description="Citizenship puts you inside the network of people and teams building humanity's future in space."
        pillars={isSeat ? SEAT_PILLARS : PILLARS}
      />

      <TestimonialsCarousel testimonials={testimonials} />

      {!isSeat && (
        <>
          <section className="relative bg-[#010208] py-20 md:py-28">
            <div className="mx-auto w-full max-w-[1100px] px-5 md:px-10">
              <SectionHeading eyebrow="How it works" title="Three steps to Citizenship" />
              <ol className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
                {STEPS.map((step, i) => (
                  <Reveal key={step.title} delay={0.08 * i} className="h-full">
                    <li className="flex h-full flex-col gap-3 rounded-3xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-md md:p-8">
                      <span className="font-RobotoMono text-xs uppercase tracking-[0.28em] text-moon-gold">
                        Step {i + 1}
                      </span>
                      <h3 className="font-heading text-lg font-semibold text-white md:text-xl">
                        {step.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-white/65 md:text-base">
                        {step.body}
                      </p>
                    </li>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>

          {offerCard}
        </>
      )}

      <section className="bg-[#010208] py-20 md:py-28">
        <div className="mx-auto w-full max-w-3xl px-5 text-white md:px-10">
          <SectionHeading eyebrow="Questions" title="Before you join" />
          <div className="mt-6">
            <FAQs faqs={isSeat ? SEAT_FAQ : FAQ} />
          </div>
        </div>
      </section>

      <InlineJoinCTA
        headline="Ready to become a Citizen?"
        subtext={`12-month Citizenship · ${price} · No automatic renewal`}
        ctaLocation="paid_landing_inline"
      />

      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-white/10 bg-[#010208] px-6 py-8 text-xs text-white/50">
        <Link href="/privacy-policy" className="hover:text-white">
          Privacy Policy
        </Link>
        <Link href="/terms-of-service" className="hover:text-white">
          Terms of Service
        </Link>
        {isSeat && (
          <Link href={SEAT_TERMS_HREF} className="hover:text-white">
            Overview Effect Flight Terms
          </Link>
        )}
        <Link href="/privacy-choices" className="hover:text-white">
          Do Not Sell or Share My Personal Information
        </Link>
      </footer>

      <StickyJoinBar price={price} href={JOIN_HREF} showAfter={heroRef} hideWhile={offerRef} />
    </section>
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
  const [citizenCount, yearlyUsd, socialProof] = await Promise.all([
    readCitizenCount(DEFAULT_CHAIN_V5),
    readPublicYearlyUsd(),
    loadJoinSocialProof(DEFAULT_CHAIN_V5),
  ])
  return {
    props: {
      angle,
      citizenCount,
      citizenYearUsd: yearlyUsd.citizenYearUsd,
      featuredCitizens: socialProof.featuredCitizens,
      featuredTeams: socialProof.featuredTeams,
      testimonials: socialProof.testimonials,
    },
    revalidate: 60,
  }
}
