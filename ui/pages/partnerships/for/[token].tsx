import {
  MOONDAO_PROOF,
  NIGHT_SHIFT_OPERATIONS,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  PRIZE_STATUS_NOTE,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  formatUSD,
  prizeBriefPath,
  prizePagePath,
  prizeSummary,
} from 'const/prizeSponsorship'
import type { GetServerSideProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect } from 'react'
import { packageById, prizeBySlug, type PackageId, type PublicPitch } from '@/lib/sponsors/deals'
import Head from '@/components/layout/Head'

type PitchProps = { pitch: PublicPitch; taken: PackageId[]; token: string; internal: boolean }
type Props = PitchProps | { unavailable: true }

/** Long enough that a mail scanner or link preview is not counted as a reader. */
const READ_AFTER_MS = 8_000

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moon-gold'

function SponsorPreview({
  company,
  prizeName,
  packageId,
}: {
  company: string
  prizeName: string
  packageId: PackageId
}) {
  return (
    <figure className="border-2 border-[#f6f3ff] bg-[#070b34]/95 p-6 md:p-8">
      {packageId === 'title' ? (
        <p className="break-words font-heading text-3xl font-semibold leading-tight md:text-4xl">
          {prizeName}, presented by <span className="text-moon-gold">{company}</span>
        </p>
      ) : (
        <>
          <p className="font-heading text-3xl font-semibold md:text-4xl">{prizeName}</p>
          <p className="mt-5 text-white/75">
            {packageId === 'partner' ? 'Prize partner' : 'Supported by'}
          </p>
          <p className="break-words font-heading text-2xl font-semibold text-moon-gold">
            {company}
          </p>
        </>
      )}
      <figcaption className="mt-6 border-t border-white/20 pt-4 text-sm text-white/70">
        A sketch of how the prize page could credit {company}. This is a proposal, not an
        announcement.
      </figcaption>
    </figure>
  )
}

function PageHead() {
  return (
    <Head
      title="Sponsorship proposal"
      description="A private sponsorship proposal from MoonDAO."
      robots="noindex, nofollow"
    />
  )
}

function PitchPage({ pitch, taken, token, internal }: PitchProps) {
  const prize = prizeBySlug(pitch.prize)!
  const offer = packageById(pitch.packageId)!
  const isNightShift = prize.slug === 'night-shift'

  useEffect(() => {
    if (internal) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const count = () => {
      document.removeEventListener('visibilitychange', restart)
      fetch('/api/sponsors/pitch-view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }).catch(() => undefined)
    }
    // Only an unbroken stretch in view counts.
    const restart = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') timer = setTimeout(count, READ_AFTER_MS)
    }
    restart()
    document.addEventListener('visibilitychange', restart)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', restart)
    }
  }, [internal, token])

  return (
    <div className="min-h-screen bg-[#010208] text-white">
      <PageHead />
      <section className="relative overflow-hidden">
        <Image
          src="/assets/home-print/earthrise.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#010208]/60 via-[#010208]/70 to-[#010208]" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-6 pb-16 pt-32 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <h1 className="break-words font-heading text-4xl font-semibold leading-tight md:text-5xl">
              {pitch.company} and {prize.name}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">{prizeSummary(prize)}</p>
            <p
              className="mt-5 max-w-xl whitespace-pre-line break-words text-lg text-white/85"
              data-testid="pitch-text"
            >
              {pitch.pitch}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a
                href={SPONSOR_CALL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`rounded-full bg-moon-gold px-7 py-3.5 font-semibold text-black hover:bg-white ${focusRing}`}
              >
                Book a call
              </a>
              <Link
                href={prizeBriefPath(prize)}
                className={`py-2 underline underline-offset-4 hover:text-moon-gold ${focusRing}`}
              >
                One-page brief to share
              </Link>
            </div>
          </div>
          <SponsorPreview company={pitch.company} prizeName={prize.name} packageId={offer.id} />
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-16 px-6 pb-24">
        <section>
          <h2 className="font-heading text-3xl font-semibold">Why this prize exists</h2>
          <div className="mt-4 max-w-3xl space-y-4 text-lg text-white/80">
            {prize.problem.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-heading text-3xl font-semibold">How a team wins</h2>
          <dl className="mt-6 grid gap-x-12 gap-y-6 md:grid-cols-2">
            {prize.requirements.map(({ title, detail }) => (
              <div key={title} className="border-t border-white/25 pt-4">
                <dt className="text-lg font-semibold">{title}</dt>
                <dd className="mt-1 text-white/75">{detail}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-white/75">
            {PRIZE_STATUS_NOTE[prize.status]}{' '}
            {prize.status === 'open' && (
              <Link
                href={prizePagePath(prize)}
                className={`underline underline-offset-4 hover:text-moon-gold ${focusRing}`}
              >
                See the prize page
              </Link>
            )}
          </p>
        </section>

        <section data-testid="pitch-offer">
          <h2 className="font-heading text-3xl font-semibold">What we suggest</h2>
          <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="text-xl">
                {offer.name}, <span className="font-semibold">{formatUSD(offer.priceUSD)}</span>
              </p>
              {taken.includes(offer.id) ? (
                <p className="mt-1 font-semibold text-moon-gold" data-testid="pitch-taken">
                  This level is already taken for {prize.name}. Book a call and we will find another
                  way to work together.
                </p>
              ) : (
                offer.availability !== 'Open' && (
                  <p className="mt-1 text-white/75">{offer.availability}.</p>
                )
              )}
              <p className="mt-2 text-white/75">
                {formatUSD(offer.purseUSD)} goes to the prize purse and{' '}
                {formatUSD(offer.operationsUSD)} runs the prize. {OPERATIONS_COVERS}
                {isNightShift && ` ${NIGHT_SHIFT_OPERATIONS}`}
              </p>
              <ul className="mt-5 list-disc space-y-2 pl-5 text-white/90 marker:text-moon-gold">
                {offer.includes.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold">Other sizes</h3>
              <ul className="mt-3 divide-y divide-white/15 border-y border-white/15">
                {SPONSOR_PACKAGES.filter((item) => item.id !== offer.id).map((item) => (
                  <li key={item.id} className="py-4">
                    <p>
                      {item.name}, {formatUSD(item.priceUSD)}
                    </p>
                    <p className="mt-1 text-sm text-white/70">
                      {item.includes.join('. ')}.
                      {taken.includes(item.id)
                        ? ` Already taken for ${prize.name}.`
                        : item.availability !== 'Open' && ` ${item.availability}.`}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-heading text-3xl font-semibold">What sponsors ask</h2>
          <dl className="mt-6 grid gap-x-12 gap-y-6 md:grid-cols-2">
            {SPONSOR_TERMS.map(({ question, answer, nightShiftNote }) => (
              <div key={question}>
                <dt className="font-semibold">{question}</dt>
                <dd className="mt-1 text-white/75">
                  {answer}
                  {isNightShift && nightShiftNote && ` ${nightShiftNote}`}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border-t border-white/25 pt-10">
          <h2 className="font-heading text-3xl font-semibold">Who we are</h2>
          <p className="mt-4 max-w-3xl text-lg text-white/80">
            MoonDAO is an open community working toward a lasting human presence on the Moon.{' '}
            {MOONDAO_PROOF.map(({ value, label }) => `${value} ${label}`).join('. ')}.
          </p>
          <p className="mt-6 text-lg">
            <a
              href={SPONSOR_CALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline underline-offset-4 hover:text-moon-gold ${focusRing}`}
            >
              Book a call with Pablo, MoonDAO’s founder
            </a>
            , or write to{' '}
            <a
              href={`mailto:${PARTNERSHIPS_EMAIL}`}
              className={`underline underline-offset-4 hover:text-moon-gold ${focusRing}`}
            >
              {PARTNERSHIPS_EMAIL}
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  )
}

function TryAgain() {
  return (
    <div className="min-h-screen bg-[#010208] text-white">
      <PageHead />
      <div className="mx-auto max-w-xl px-6 pb-24 pt-32">
        <h1 className="font-heading text-4xl font-semibold leading-tight">
          This page could not load just now
        </h1>
        <p className="mt-5 text-lg text-white/85">
          Please try again shortly. If it keeps happening, write to{' '}
          <a
            href={`mailto:${PARTNERSHIPS_EMAIL}`}
            className={`underline underline-offset-4 hover:text-moon-gold ${focusRing}`}
          >
            {PARTNERSHIPS_EMAIL}
          </a>
          .
        </p>
      </div>
    </div>
  )
}

export default function PitchRoute(props: Props) {
  return 'unavailable' in props ? <TryAgain /> : <PitchPage {...props} />
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, query, res }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  // The address is the key to this page, so it is never passed on.
  res.setHeader('Referrer-Policy', 'no-referrer')
  const { loadPitchPage } = await import('@/lib/sponsors/dealStore')
  const token = String(params?.token ?? '')
  const { page, failed } = await loadPitchPage(token)
  if (failed) {
    res.statusCode = 503
    return { props: { unavailable: true } }
  }
  if (!page) return { notFound: true }
  return { props: { ...page, token, internal: query.internal === '1' } }
}
