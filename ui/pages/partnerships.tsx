import { CalendarDaysIcon, DocumentTextIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import {
  MOONDAO_PROOF,
  NIGHT_SHIFT_BRIEF_PATH,
  NIGHT_SHIFT_PROBLEM,
  NIGHT_SHIFT_RACE_PATH,
  NIGHT_SHIFT_REQUIREMENTS,
  NIGHT_SHIFT_SUMMARY,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  formatUSD,
  partnershipMailto,
} from 'const/nightShiftSponsorship'
import Link from 'next/link'
import { trackSponsorCtaClick } from '@/lib/analytics/ga4'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import WebsiteHead from '@/components/layout/Head'

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moon-gold'
const primaryButton = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-moon-gold px-6 py-3 font-semibold text-black hover:bg-white ${focusRing}`
const secondaryButton = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/30 px-6 py-3 font-medium text-white hover:bg-white/10 ${focusRing}`

const otherWays = [
  {
    title: 'Sponsor another lunar prize',
    description: 'Back a race on landing, driving or finding water ice on the Moon.',
    href: '/deprize',
    example: 'See the open prizes',
  },
  {
    title: 'Run a lunar mission lab',
    description:
      'Give students or early-career engineers a real question to answer with public lunar data.',
    href: '/project/274',
    example: 'See the Lunar Ledger project',
  },
  {
    title: 'Fund hands-on training',
    description: 'Pay for spaceflight training that students could not otherwise afford.',
    href: '/project/276',
    example: 'See a training scholarship project',
  },
]

function BookCall({ location }: { location: string }) {
  return (
    <a
      href={SPONSOR_CALL_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={primaryButton}
      onClick={() => trackSponsorCtaClick({ action: 'book_call', cta_location: location })}
    >
      <CalendarDaysIcon className="h-5 w-5" aria-hidden="true" />
      Book a call
    </a>
  )
}

export default function Partnerships() {
  return (
    <>
      <WebsiteHead
        title="Sponsor the Night Shift lunar power prize"
        description="Fund a prize for the first power system that can work through a full lunar night. Sponsorships from $10,000."
      />
      <Container>
        <ContentLayout
          header="Sponsor the Night Shift prize"
          description={
            <p className="max-w-2xl text-lg leading-relaxed text-gray-200">{NIGHT_SHIFT_SUMMARY}</p>
          }
          maxWidth="1000px"
        >
          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
            <BookCall location="hero" />
            <Link
              href={NIGHT_SHIFT_BRIEF_PATH}
              className={secondaryButton}
              onClick={() => trackSponsorCtaClick({ action: 'open_brief', cta_location: 'hero' })}
            >
              <DocumentTextIcon className="h-5 w-5" aria-hidden="true" />
              Read the one-page brief
            </Link>
          </div>
          <p className="mt-4 text-sm text-gray-400">
            The prize is in preparation. Rules may change until it opens.
          </p>

          <section className="mt-14" aria-labelledby="why">
            <h2 id="why" className="text-2xl font-semibold text-white">
              The Moon has a power problem
            </h2>
            <div className="mt-4 max-w-prose space-y-4 leading-relaxed text-gray-200">
              {NIGHT_SHIFT_PROBLEM.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>

          <section className="mt-14" aria-labelledby="bar">
            <h2 id="bar" className="text-2xl font-semibold text-white">
              What a team has to do
            </h2>
            <dl className="mt-6 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {NIGHT_SHIFT_REQUIREMENTS.map(({ title, detail }) => (
                <div key={title}>
                  <dt className="text-lg font-semibold text-white">{title}</dt>
                  <dd className="mt-1 leading-relaxed text-gray-300">{detail}</dd>
                </div>
              ))}
            </dl>
            <Link
              href={NIGHT_SHIFT_RACE_PATH}
              className={`mt-6 inline-block py-2 text-moon-gold underline underline-offset-4 ${focusRing}`}
            >
              See the companies working on it
            </Link>
          </section>

          <section className="mt-14" aria-labelledby="packages">
            <h2 id="packages" className="text-2xl font-semibold text-white">
              Ways to sponsor
            </h2>
            <p className="mt-3 max-w-prose leading-relaxed text-gray-300">
              Every sponsorship is split between the purse and the cost of running the prize.{' '}
              {OPERATIONS_COVERS}
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {SPONSOR_PACKAGES.map((item) => (
                <article
                  key={item.id}
                  className={`flex flex-col rounded-2xl border p-6 ${
                    item.id === 'title' ? 'border-moon-gold' : 'border-white/15'
                  }`}
                >
                  <h3 className="text-lg font-semibold text-white">{item.name}</h3>
                  <p className="text-sm text-gray-400">{item.availability}</p>
                  <p className="mt-4 text-3xl font-semibold text-white">
                    {formatUSD(item.priceUSD)}
                  </p>
                  <dl className="mt-4 space-y-1 border-y border-white/15 py-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-300">To the purse</dt>
                      <dd className="font-medium text-white">{formatUSD(item.purseUSD)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-300">To run the prize</dt>
                      <dd className="font-medium text-white">{formatUSD(item.operationsUSD)}</dd>
                    </div>
                  </dl>
                  <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-200 marker:text-gray-500">
                    {item.includes.map((benefit) => (
                      <li key={benefit}>{benefit}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <p className="mt-4 max-w-prose leading-relaxed text-gray-300">
              You can also give a test chamber, equipment or expert time. Tell us what you have.
            </p>
          </section>

          <section className="mt-14" aria-labelledby="terms">
            <h2 id="terms" className="text-2xl font-semibold text-white">
              Before you decide
            </h2>
            <dl className="mt-6 divide-y divide-white/15 border-y border-white/15">
              {SPONSOR_TERMS.map(({ question, answer }) => (
                <div key={question} className="grid gap-2 py-5 md:grid-cols-[2fr_3fr] md:gap-10">
                  <dt className="font-semibold text-white">{question}</dt>
                  <dd className="leading-relaxed text-gray-300">{answer}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="mt-14" aria-labelledby="who">
            <h2 id="who" className="text-2xl font-semibold text-white">
              Who we are
            </h2>
            <p className="mt-3 max-w-prose leading-relaxed text-gray-200">
              MoonDAO is an open community working toward a lasting human presence on the Moon.
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-6 md:grid-cols-4">
              {MOONDAO_PROOF.map(({ value, label }) => (
                <div key={label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-sm leading-snug text-gray-300">{label}</dt>
                  <dd className="text-3xl font-semibold text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            className="mt-14 rounded-2xl border border-white/15 p-6 md:p-8"
            aria-labelledby="talk"
          >
            <h2 id="talk" className="text-2xl font-semibold text-white">
              Talk to us
            </h2>
            <p className="mt-3 max-w-prose leading-relaxed text-gray-200">
              Book a call with Pablo, MoonDAO’s founder, or write to {PARTNERSHIPS_EMAIL}.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <BookCall location="footer" />
              <a
                href={partnershipMailto('Night Shift')}
                className={secondaryButton}
                onClick={() => trackSponsorCtaClick({ action: 'email', cta_location: 'footer' })}
              >
                <EnvelopeIcon className="h-5 w-5" aria-hidden="true" />
                Email us
              </a>
            </div>
          </section>

          <section className="mb-8 mt-14" aria-labelledby="other">
            <h2 id="other" className="text-2xl font-semibold text-white">
              Other ways to work together
            </h2>
            <ul className="mt-6 grid gap-8 md:grid-cols-3">
              {otherWays.map(({ title, description, href, example }) => (
                <li key={title}>
                  <h3 className="font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-300">{description}</p>
                  <Link
                    href={href}
                    className={`mt-1 inline-block py-2 text-sm text-moon-gold underline underline-offset-4 ${focusRing}`}
                  >
                    {example}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </ContentLayout>
        <ExpandedFooter hasCallToAction={false} isFullwidth={false} />
      </Container>
    </>
  )
}
