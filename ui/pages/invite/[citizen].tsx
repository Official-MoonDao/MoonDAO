import { COUNTRY_COUNT } from 'const/citizenHomeContent'
import { DEFAULT_CHAIN_V5, DEPLOYED_ORIGIN } from 'const/config'
import { JOIN_FILM_VIMEO_ID, joinFilm, type TestimonialWithPhoto } from 'const/joinPageContent'
import type { GetStaticPaths, GetStaticProps } from 'next'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useRef } from 'react'
import type { Inviter } from '@/lib/citizen/inviter'
import { citizenIdFromSlug, inviteSlug, referralToken } from '@/lib/citizen/referralTrial'
import CampaignFooter from '@/components/citizenship/CampaignFooter'
import CheckIcon from '@/components/citizenship/CheckIcon'
import StickyJoinBar from '@/components/citizenship/StickyJoinBar'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import PrintHead from '@/components/home/citizen/PrintHead'
import Reveal from '@/components/home/citizen/Reveal'
import s from '@/components/home/citizen/Sections.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'
import CampaignStats from '@/components/join/CampaignStats'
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
  'See how to apply for space jobs',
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
  const heroRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLElement>(null)
  const title = `${name} is giving you a free month at MoonDAO`
  const href = `/citizen?invite=${referralToken(inviter.wallet)}`
  const stats = [
    ...(citizenCount
      ? [{ value: citizenCount.toLocaleString('en-US'), label: 'Citizens have joined' }]
      : []),
    { value: String(COUNTRY_COUNT), label: 'Countries they live in' },
    { value: '2', label: 'Citizens sent to space' },
  ]

  return (
    <div className={`${styles.root} ${c.page}`}>
      <PrintHead />
      <Head
        title={title}
        description="Meet astronauts, scientists, and space builders. Free for 30 days, no payment needed."
        image={`${DEPLOYED_ORIGIN}/api/og/invite?id=${id}`}
        imageWidth={1200}
        imageHeight={630}
        imageType="image/jpeg"
        robots="noindex, nofollow"
      />

      <section className={`${styles.print} ${c.hero}`}>
        <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 100%" priority>
          <div className={c.heroShade} />
        </Backdrop>
        <div className={`${styles.wrap} ${JOIN_FILM_VIMEO_ID ? c.heroGrid : ''}`}>
          {/* The film stays outside: its own button isn't a click on the hero, and the join bar
              shows as soon as this button is out of view. */}
          <div ref={heroRef} data-cta-location="invite_hero" className={styles.enterText}>
            <Image
              src="/Original_White.png"
              alt="MoonDAO"
              width={1232}
              height={345}
              priority
              sizes="144px"
              className={c.logo}
            />
            <InviterAvatar name={name} image={image} size={104} priority />
            <h1 className={`${styles.display} ${c.h1} ${c.h1Long} mt-6`}>{title}</h1>
            <ul className={`${s.included} ${c.benefits}`}>
              {BENEFITS.map((benefit) => (
                <li key={benefit} className={s.includedItem}>
                  <CheckIcon />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
            <div className={c.cta}>
              <CtaButton href={href}>{CTA}</CtaButton>
            </div>
            <p className={c.price}>Free for 30 days. No payment needed. Never renews on its own.</p>
          </div>
          {JOIN_FILM_VIMEO_ID && (
            <div className={`${styles.enterPicture} ${c.film}`}>
              <FilmPlayer
                vimeoId={JOIN_FILM_VIMEO_ID}
                film={joinFilm}
                playLabel="Watch the film"
                eventPrefix="invite_film"
                endCard={{
                  title: `${name} is giving you a free month`,
                  ctaLabel: CTA,
                  ctaHref: href,
                  replayLabel: 'Watch again',
                }}
              />
            </div>
          )}
        </div>
      </section>

      <CampaignStats stats={stats} />

      <FeaturedCitizensMarquee
        citizens={featuredCitizens}
        cardHref={href}
        ctaLocation="invite_citizens"
      />
      <FeaturedTeamsMarquee teams={featuredTeams} cardHref={href} ctaLocation="invite_teams" />
      <TestimonialsCarousel testimonials={testimonials} />

      <section
        ref={footerRef}
        data-cta-location="invite_footer"
        className={`${s.section} ${styles.print} ${c.fromViolet}`}
      >
        <Reveal className={`${styles.wrap} ${c.closing}`}>
          <InviterAvatar name={name} image={image} size={88} />
          <h2 className={`${styles.heading} max-w-full break-words`}>Join {name} at MoonDAO</h2>
          <CtaButton href={href}>{CTA}</CtaButton>
        </Reveal>
      </section>

      <CampaignFooter>
        MoonDAO rewards {name} if you become a paying member. You never pay more because of it.
      </CampaignFooter>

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
    async ({ loadJoinSocialProof, readCitizenCount }) => {
      const [citizenCount, social] = await Promise.all([
        readCitizenCount(DEFAULT_CHAIN_V5),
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
