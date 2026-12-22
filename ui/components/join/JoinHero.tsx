import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import {
  JOIN_FILM_VIMEO_ID,
  annualPaymentTerms,
  citizenVotingTerms,
  joinFilm,
} from 'const/joinPageContent'
import useTranslation from 'next-translate/useTranslation'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { resolveCitizenCount } from '@/lib/stats/publicFigures'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useRead from '@/lib/thirdweb/hooks/useRead'
import CountUp from '@/components/home/landing/CountUp'
import CtaButton from '@/components/home/landing/CtaButton'
import Reveal from '@/components/home/landing/Reveal'
import Starfield from '@/components/home/landing/Starfield'
import FilmPlayer from '@/components/layout/FilmPlayer'

type JoinHeroProps = {
  /** On-chain Citizen totalSupply. Null when the server could not read it. */
  citizenCount: number | null
  citizenPrice: string
  teamPrice?: string
  includesMooney: boolean
  /** Overrides for campaign landing pages. /join uses the defaults. */
  /** Shown above the headline, e.g. the logo on a page without site navigation. */
  eyebrow?: ReactNode
  title?: ReactNode
  subtitle?: ReactNode
}

function supplyToNumber(supply: unknown): number | null {
  if (supply == null) return null
  const count = Number(
    typeof supply === 'bigint' ||
      (typeof supply === 'object' && supply !== null && 'toString' in supply)
      ? (supply as { toString: () => string }).toString()
      : supply
  )
  return Number.isFinite(count) && count >= 0 ? count : null
}

export default function JoinHero({
  citizenCount,
  citizenPrice,
  teamPrice,
  includesMooney,
  eyebrow,
  title,
  subtitle,
}: JoinHeroProps) {
  const { t } = useTranslation('common')
  const hasServerSupply = citizenCount != null && citizenCount > 0
  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const citizenContract = useContract({
    chain: DEFAULT_CHAIN_V5,
    address: hasServerSupply ? '' : CITIZEN_ADDRESSES[chainSlug] || '',
    abi: CitizenABI,
  })
  // Only hit the chain in the browser when getStaticProps could not read
  // totalSupply. Until that read lands, resolveCitizenCount supplies the
  // last-known ballpark so the first HTML is never a literal zero.
  const { data: supply } = useRead({
    contract: citizenContract,
    method: 'totalSupply',
    params: hasServerSupply ? [null] : [],
  })
  const liveSupply = hasServerSupply ? citizenCount : supplyToNumber(supply)
  const stats = [
    { value: resolveCitizenCount(liveSupply), suffix: '+', label: 'Citizens' },
    { value: 100, suffix: '+', label: 'Projects funded' },
    { value: 8, prefix: '$', suffix: 'M+', label: 'Raised by our community' },
    { value: 2, label: 'Astronauts sent to space' },
  ]

  // With the film live, the hero splits: copy on the left, the film's frame on
  // the right (stacked under the CTAs on mobile).
  const hasFilm = !!JOIN_FILM_VIMEO_ID

  return (
    <>
      <section
        data-cta-location="hero"
        className={`relative flex w-full flex-col overflow-hidden bg-[#010208] ${
          hasFilm ? 'min-h-[60svh]' : 'h-[60svh] min-h-[480px]'
        }`}
      >
        <div className="absolute inset-0 scale-[1.1]">
          <Image
            src="/assets/NetworkHero.webp"
            alt="Space Acceleration Network"
            fill
            priority
            className="object-cover"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-[#010208]/80 via-[#010208]/35 to-[#010208]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-20%,rgba(66,94,235,0.28),transparent_60%)]" />
        <Starfield className="opacity-70" />

        <div
          className={`relative z-10 mx-auto flex w-full flex-1 flex-col items-center justify-center px-6 py-24 text-center md:px-10 ${
            hasFilm
              ? 'max-w-[1400px] gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14 lg:py-20 lg:text-left'
              : 'max-w-4xl'
          }`}
        >
          <div>
            {eyebrow && (
              <div className={`mb-8 flex justify-center ${hasFilm ? 'lg:justify-start' : ''}`}>
                {eyebrow}
              </div>
            )}
            {/* Not wrapped in Reveal: it server-renders at opacity 0, which hides the
                headline and CTA until hydration on slow phones. */}
            <h1 className="font-heading font-semibold leading-[1.1] text-white text-3xl md:text-5xl drop-shadow-lg">
              {title ?? 'Join the Space Acceleration Network'}
            </h1>
            <p
              className={`mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/85 md:text-xl drop-shadow-lg ${
                hasFilm ? 'lg:mx-0' : ''
              }`}
            >
              {subtitle ?? (
                <>
                  Meet space builders, pitch a project for funding, or bring your team to the
                  network.
                </>
              )}
            </p>
            <div
              className={`mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row ${
                hasFilm ? 'lg:justify-start' : ''
              }`}
            >
              <div className="flex flex-col items-center gap-2">
                <CtaButton href="/citizen" variant="primary">
                  Become a Citizen
                </CtaButton>
                <span className="text-sm font-semibold text-white">{citizenPrice}</span>
              </div>
              {teamPrice && (
                <div className="flex flex-col items-center gap-2">
                  <CtaButton href="/team" variant="secondary">
                    Create a Team
                  </CtaButton>
                  <span className="text-sm font-semibold text-white">{teamPrice}</span>
                </div>
              )}
            </div>
            <div className="mt-4 space-y-2 text-sm leading-relaxed text-white/80">
              <p>{annualPaymentTerms}</p>
              <p>{citizenVotingTerms(includesMooney)}</p>
            </div>
          </div>
          {hasFilm && (
            <Reveal delay={0.25} className="w-full max-w-2xl lg:max-w-none">
              <FilmPlayer
                vimeoId={JOIN_FILM_VIMEO_ID}
                film={joinFilm}
                playLabel={t('joinFilmPlay')}
                eventPrefix="join_film"
                endCard={{
                  title: t('joinFilmEndTitle'),
                  ctaLabel: t('joinFilmEndCta'),
                  ctaHref: '/citizen',
                  replayLabel: t('filmReplay'),
                }}
                caption={
                  <>
                    <span className="font-semibold text-white/85">{t('joinFilmTitle')}</span> ·{' '}
                    {t('joinFilmSub')}
                  </>
                }
              />
            </Reveal>
          )}
        </div>
      </section>

      <div className="relative z-10 border-t border-white/10 bg-[#010208]">
        <div className="mx-auto grid w-full max-w-[1400px] grid-cols-2 divide-x divide-white/10 lg:grid-cols-4">
          {stats.map((stat, i) => (
            <Reveal
              key={stat.label}
              delay={i * 0.08}
              className={`flex flex-col items-center gap-1 px-4 py-5 md:py-7 ${
                i >= 2 ? 'border-t border-white/10 lg:border-t-0' : ''
              }`}
            >
              <CountUp
                to={stat.value}
                prefix={stat.prefix}
                suffix={stat.suffix}
                className="font-heading font-semibold text-2xl text-white md:text-4xl"
              />
              <span className="text-center font-RobotoMono text-[10px] uppercase tracking-[0.2em] text-white/70 md:text-xs">
                {stat.label}
              </span>
            </Reveal>
          ))}
        </div>
      </div>
    </>
  )
}
