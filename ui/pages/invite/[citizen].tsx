import { DEFAULT_CHAIN_V5, DEPLOYED_ORIGIN } from 'const/config'
import { JOIN_FILM_VIMEO_ID, joinFilm, type TestimonialWithPhoto } from 'const/joinPageContent'
import type { GetStaticPaths, GetStaticProps } from 'next'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRef } from 'react'
import type { Inviter } from '@/lib/citizen/inviter'
import { citizenIdFromSlug, inviteSlug, referralToken } from '@/lib/citizen/referralTrial'
import StickyJoinBar from '@/components/citizenship/StickyJoinBar'
import CtaButton from '@/components/home/landing/CtaButton'
import type { FeaturedCitizen } from '@/components/join/FeaturedCitizensMarquee'
import type { FeaturedTeam } from '@/components/join/FeaturedTeamsMarquee'
import FilmPlayer from '@/components/layout/FilmPlayer'
import Head from '@/components/layout/Head'
import { SectionSkeleton } from '@/components/layout/SkeletonLoader'
import InviterAvatar from '@/components/referral/InviterAvatar'

const FeaturedCitizensMarquee = dynamic(() => import('@/components/join/FeaturedCitizensMarquee'), {
  loading: () => <SectionSkeleton minHeight="min-h-[300px]" />,
})
const FeaturedTeamsMarquee = dynamic(() => import('@/components/join/FeaturedTeamsMarquee'), {
  loading: () => <SectionSkeleton minHeight="min-h-[300px]" />,
})
const TestimonialsCarousel = dynamic(() => import('@/components/join/TestimonialsCarousel'), {
  loading: () => <SectionSkeleton />,
})

const CTA = 'Claim your free month'
const BENEFITS = [
  'Meet astronauts, scientists, and space builders',
  'Pitch your space project for funding',
  'See how to apply for open roles in space',
  'Compete to fly with Frank White',
]

type InvitePageProps = {
  inviter: Inviter
  citizenCount: number | null
  featuredCitizens: FeaturedCitizen[]
  featuredTeams: FeaturedTeam[]
  testimonials: TestimonialWithPhoto[]
}

/**
 * Where a citizen's shared link lands. One action and no site navigation, like
 * the paid landing page (see the chromeless list in Layout.tsx).
 */
export default function InvitePage({
  inviter,
  citizenCount,
  featuredCitizens,
  featuredTeams,
  testimonials,
}: InvitePageProps) {
  const { id, name, image } = inviter
  const heroRef = useRef<HTMLElement>(null)
  const footerRef = useRef<HTMLElement>(null)
  const title = `${name} is giving you a free month at MoonDAO`
  const href = `/citizen?invite=${referralToken(inviter.wallet)}`
  const stats = [
    ...(citizenCount ? [[citizenCount.toLocaleString('en-US'), 'Citizens have joined']] : []),
    ['38+', 'Countries'],
    ['2', 'Citizens sent to space'],
  ]

  return (
    <div className="overflow-hidden bg-[#010208] pb-20 md:pb-0">
      <Head
        title={title}
        description="Meet astronauts, scientists, and space builders. Free for 30 days, no payment needed."
        image={`${DEPLOYED_ORIGIN}/api/og/invite?id=${id}`}
        imageWidth={1200}
        imageHeight={630}
        imageType="image/jpeg"
        robots="noindex, nofollow"
      />

      <section
        ref={heroRef}
        data-cta-location="invite_hero"
        className="relative flex min-h-[88svh] w-full flex-col overflow-hidden"
      >
        <Image
          src="/assets/NetworkHero.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#010208]/80 via-[#010208]/55 to-[#010208]" />

        <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <Image
            src="/Original_White.png"
            alt="MoonDAO"
            width={1232}
            height={345}
            priority
            className="mb-8 h-auto w-32 md:w-36"
          />
          <InviterAvatar name={name} image={image} size={136} priority />
          <h1 className="mt-6 max-w-full break-words font-heading text-3xl font-semibold leading-[1.15] text-white md:text-5xl">
            {title}
          </h1>
          <ul className="mt-6 space-y-2 text-left text-base text-white/85 md:text-lg">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex gap-3">
                <span aria-hidden="true" className="text-moon-gold">
                  ✓
                </span>
                {benefit}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <CtaButton href={href} variant="primary">
              {CTA}
            </CtaButton>
          </div>
          <p className="mt-4 text-sm font-medium text-white/85">
            Free for 30 days. No payment needed. Never renews on its own.
          </p>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-3xl divide-x divide-white/10 px-4 py-6">
        {stats.map(([value, label]) => (
          <div key={label} className="flex flex-1 flex-col items-center gap-1 px-2 text-center">
            <span className="font-heading text-2xl font-semibold text-white md:text-4xl">
              {value}
            </span>
            <span className="text-xs text-white/70 md:text-sm">{label}</span>
          </div>
        ))}
      </div>

      <FeaturedCitizensMarquee
        citizens={featuredCitizens}
        cardHref={href}
        ctaLocation="invite_citizens"
      />

      {JOIN_FILM_VIMEO_ID && (
        <div className="mx-auto w-full max-w-3xl px-6">
          <FilmPlayer
            vimeoId={JOIN_FILM_VIMEO_ID}
            film={joinFilm}
            playLabel="Watch the film"
            eventPrefix="invite_film"
            endCard={{
              title: `${name} is giving you a free month`,
              ctaLabel: CTA,
              ctaHref: href,
              replayLabel: 'Replay',
            }}
          />
        </div>
      )}

      <FeaturedTeamsMarquee teams={featuredTeams} cardHref={href} ctaLocation="invite_teams" />
      <TestimonialsCarousel testimonials={testimonials} />

      <section
        ref={footerRef}
        data-cta-location="invite_footer"
        className="flex flex-col items-center gap-6 px-6 pb-16 pt-8 text-center"
      >
        <InviterAvatar name={name} image={image} size={72} />
        <h2 className="max-w-full break-words font-heading text-2xl font-semibold text-white md:text-4xl">
          Join {name} at MoonDAO
        </h2>
        <CtaButton href={href} variant="primary">
          {CTA}
        </CtaButton>
      </section>

      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-white/10 px-6 py-6 text-center text-xs text-white/60">
        <p className="w-full">
          MoonDAO rewards {name} if you become a paying member. You never pay more because of it.
        </p>
        <Link href="/privacy-policy" className="hover:text-white">
          Privacy Policy
        </Link>
        <Link href="/terms-of-service" className="hover:text-white">
          Terms of Service
        </Link>
        <Link href="/privacy-choices" className="hover:text-white">
          Do Not Sell or Share My Personal Information
        </Link>
      </footer>

      <StickyJoinBar
        price="Free for 30 days"
        note="No payment needed"
        cta="Claim it"
        href={href}
        showAfter={heroRef}
        hideWhile={footerRef}
      />
    </div>
  )
}

type SocialProof = Omit<InvitePageProps, 'inviter'>
const SOCIAL_PROOF_TTL_MS = 10 * 60 * 1000
let cachedProof: { at: number; proof: Promise<SocialProof> } | null = null

/** The same for every invite, so one read serves all the pages built around it. */
function readSocialProof(): Promise<SocialProof> {
  if (cachedProof && Date.now() - cachedProof.at < SOCIAL_PROOF_TTL_MS) return cachedProof.proof
  const proof = import('@/lib/join/socialProof').then(
    async ({ loadJoinSocialProof, readIssuedCounts }) => {
      const [{ citizenCount }, social] = await Promise.all([
        readIssuedCounts(DEFAULT_CHAIN_V5),
        loadJoinSocialProof(DEFAULT_CHAIN_V5),
      ])
      return {
        citizenCount,
        featuredCitizens: social.featuredCitizens,
        featuredTeams: social.featuredTeams,
        testimonials: social.testimonials,
      }
    }
  )
  cachedProof = { at: Date.now(), proof }
  // Both readers return empty lists on failure. Do not hold on to those.
  proof.then(
    ({ featuredCitizens }) => {
      if (!featuredCitizens.length) cachedProof = null
    },
    () => {
      cachedProof = null
    }
  )
  return proof
}

export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' })

export const getStaticProps: GetStaticProps<InvitePageProps> = async ({ params }) => {
  const redirectTo = (destination: string, revalidate: number) => ({
    redirect: { destination, permanent: false },
    revalidate,
  })
  const slug = String(params?.citizen ?? '')
  const id = citizenIdFromSlug(slug)
  if (id === null) return redirectTo('/join', 3600)

  const { readInviter } = await import('@/lib/citizen/inviter')
  let inviter: Inviter | null
  try {
    inviter = await readInviter({ id })
  } catch (err) {
    console.error('[invite] citizen lookup failed:', err)
    return redirectTo('/join', 5)
  }
  // Short, because a brand new citizen's profile takes a moment to show up.
  if (!inviter) return redirectTo('/join', 10)

  // The id decides who this is. Fix the name, so a link cannot claim to be
  // from someone else.
  const expected = inviteSlug(inviter)
  if (slug !== expected) return redirectTo(`/invite/${expected}`, 60)
  return { props: { inviter, ...(await readSocialProof()) }, revalidate: 300 }
}
