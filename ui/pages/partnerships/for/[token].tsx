import {
  MOONDAO_PROOF,
  NIGHT_SHIFT_OPERATIONS,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  PRIZE_STATUS_NOTE,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  prizeBriefPath,
  prizePagePath,
  prizeSummary,
  type SponsorPackage,
} from 'const/prizeSponsorship'
import type { GetServerSideProps } from 'next'
import Link from 'next/link'
import { useEffect } from 'react'
import { packageById, prizeBySlug, type PackageId, type PublicPitch } from '@/lib/sponsors/deals'
import DirectoryShell from '@/components/directory/DirectoryShell'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import MessagePage from '@/components/layout/MessagePage'
import partner from '@/components/project/Partnerships.module.css'
import styles from '@/components/project/Pitch.module.css'
import layout from '@/components/project/ProjectSystem.module.css'
import SponsorPackages from '@/components/project/SponsorPackages'

type PitchProps = { pitch: PublicPitch; taken: PackageId[]; token: string; internal: boolean }
type Props = PitchProps | { unavailable: true }

/** Long enough that a mail scanner or link preview is not counted as a reader. */
const READ_AFTER_MS = 8_000

/** How the prize page could credit them. */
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
    <figure className={styles.preview}>
      {packageId === 'title' ? (
        <p className={home.title}>
          {prizeName}, presented by <strong>{company}</strong>
        </p>
      ) : (
        <>
          <p className={home.title}>{prizeName}</p>
          <p className={styles.credit}>
            {packageId === 'partner' ? 'Prize partner' : 'Supported by'}
          </p>
          <p className={home.title}>
            <strong>{company}</strong>
          </p>
        </>
      )}
      <figcaption>
        A sketch of how the prize page could credit {company}. This is a proposal, not an
        announcement.
      </figcaption>
    </figure>
  )
}

function BookCall() {
  return (
    <a href={SPONSOR_CALL_URL} target="_blank" rel="noopener noreferrer" className={home.button}>
      <span>Book a call</span>
      <Arrow className={home.buttonArrow} />
    </a>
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

  const note = (item: SponsorPackage) => {
    const suggested = item.id === offer.id
    if (taken.includes(item.id)) {
      return suggested ? (
        <strong className={partner.open} data-testid="pitch-taken">
          This level is already taken for {prize.name}. Book a call and we will find another way to
          work together.
        </strong>
      ) : (
        `Already taken for ${prize.name}`
      )
    }
    if (!suggested) return item.availability
    return item.availability === 'Open' ? 'Our suggestion' : `Our suggestion. ${item.availability}.`
  }

  return (
    <>
      <PageHead />
      <DirectoryShell
        title={`${pitch.company} and ${prize.name}`}
        longTitle
        intro={prizeSummary(prize)}
        details={
          <div className={layout.cta}>
            <BookCall />
            <Link href={prizeBriefPath(prize)} className={home.ghost}>
              One-page brief to share
            </Link>
          </div>
        }
        artwork="/assets/home-print/launch-land.webp"
        focus="70% 60%"
      >
        <div className={layout.sections}>
          <section className={layout.intro}>
            <p className={styles.pitch} data-testid="pitch-text">
              {pitch.pitch}
            </p>
            <SponsorPreview company={pitch.company} prizeName={prize.name} packageId={offer.id} />
          </section>

          <section className={layout.group} aria-labelledby="why">
            <h2 id="why" className={home.title}>
              Why this prize exists
            </h2>
            <div className={styles.words}>
              {prize.problem.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>

          <section className={layout.group} aria-labelledby="win">
            <h2 id="win" className={home.title}>
              How a team wins
            </h2>
            <div>
              <dl className={partner.terms}>
                {prize.requirements.map(({ title, detail }) => (
                  <div key={title}>
                    <dt>{title}</dt>
                    <dd>{detail}</dd>
                  </div>
                ))}
              </dl>
              <p className={partner.lead}>{PRIZE_STATUS_NOTE[prize.status]}</p>
              {prize.status === 'open' && (
                <div className={partner.links}>
                  <Link href={prizePagePath(prize)}>See the prize page</Link>
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="offer" data-testid="pitch-offer">
            <h2 id="offer" className={home.title}>
              What we suggest
            </h2>
            <p className={partner.lead}>
              Every sponsorship is split between the purse and the cost of running the prize.{' '}
              {OPERATIONS_COVERS}
              {isNightShift && ` ${NIGHT_SHIFT_OPERATIONS}`}
            </p>
            <SponsorPackages
              packages={[offer, ...SPONSOR_PACKAGES.filter((item) => item.id !== offer.id)]}
              note={note}
            />
          </section>

          <section className={layout.group} aria-labelledby="ask">
            <h2 id="ask" className={home.title}>
              What sponsors ask
            </h2>
            <dl className={partner.terms}>
              {SPONSOR_TERMS.map(({ question, answer, nightShiftNote }) => (
                <div key={question}>
                  <dt>{question}</dt>
                  <dd>
                    {answer}
                    {isNightShift && nightShiftNote && ` ${nightShiftNote}`}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={layout.group} aria-labelledby="who">
            <div>
              <h2 id="who" className={home.title}>
                Who we are
              </h2>
              <p>
                MoonDAO is an open community working toward a lasting human presence on the Moon.
              </p>
            </div>
            <dl className={partner.proof}>
              {MOONDAO_PROOF.map(({ value, label }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="talk">
            <h2 id="talk" className={home.title}>
              Talk to us
            </h2>
            <p className={partner.lead}>
              Book a call with Pablo, MoonDAO’s founder, or write to {PARTNERSHIPS_EMAIL}.
            </p>
            <div className={layout.cta}>
              <BookCall />
              <a href={`mailto:${PARTNERSHIPS_EMAIL}`} className={home.ghost}>
                Email us
              </a>
            </div>
          </section>
        </div>
      </DirectoryShell>
    </>
  )
}

function TryAgain() {
  return (
    <>
      <PageHead />
      <MessagePage
        title="This page didn’t load"
        text="Please try again shortly. If it keeps happening, write to us."
        actions={
          <>
            <button type="button" className={home.button} onClick={() => window.location.reload()}>
              Try again
            </button>
            <a href={`mailto:${PARTNERSHIPS_EMAIL}`}>{PARTNERSHIPS_EMAIL}</a>
          </>
        }
      />
    </>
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
