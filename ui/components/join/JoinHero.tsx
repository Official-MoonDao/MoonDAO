import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import {
  JOIN_FILM_VIMEO_ID,
  annualPaymentTerms,
  citizenVotingTerms,
  joinFilm,
} from 'const/joinPageContent'
import useTranslation from 'next-translate/useTranslation'
import type { ReactNode } from 'react'
import { formatCountStat, resolveCitizenCount } from '@/lib/stats/publicFigures'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useRead from '@/lib/thirdweb/hooks/useRead'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import CtaButton from '@/components/home/landing/CtaButton'
import FilmPlayer from '@/components/layout/FilmPlayer'
import CampaignStats from './CampaignStats'
import c from './Campaign.module.css'

type JoinHeroProps = {
  /** On-chain Citizen totalSupply. Null when the server could not read it. */
  citizenCount: number | null
  citizenPrice: string
  /** The part of the price that buys MOONEY, from 0 to 1. */
  mooneyShare: number | null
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
  mooneyShare,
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

  return (
    <>
      <section data-cta-location="hero" className={`${styles.print} ${c.hero}`}>
        <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 100%" priority>
          <div className={c.heroShade} />
        </Backdrop>
        <div className={`${styles.wrap} ${c.heroGrid}`}>
          <div className={styles.enterText}>
            {eyebrow}
            <h1 className={`${styles.display} ${c.h1}`}>
              {title ?? 'Join the Space Acceleration Network'}
            </h1>
            <p className={c.lead}>
              {subtitle ??
                'Meet space builders, pitch a project for funding, or bring your team to the network.'}
            </p>
            <div className={c.cta}>
              <CtaButton href="/citizen">Become a Citizen</CtaButton>
            </div>
            <p className={c.price}>{citizenPrice}</p>
            <div className={c.terms}>
              <p>{annualPaymentTerms}</p>
              <p>{citizenVotingTerms(mooneyShare)}</p>
            </div>
          </div>
          {JOIN_FILM_VIMEO_ID && (
            <div className={styles.enterPicture}>
              <div className={c.film}>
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
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <CampaignStats
        stats={[
          {
            value: formatCountStat(resolveCitizenCount(liveSupply), '', '+'),
            label: 'Citizens',
          },
          { value: '100+', label: 'Projects funded' },
          { value: '$8M+', label: 'Raised by our community' },
          { value: '2', label: 'Astronauts sent to space' },
        ]}
      />
    </>
  )
}
