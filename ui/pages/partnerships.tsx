import { CalendarDaysIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import {
  MOONDAO_PROOF,
  NEW_PRIZE_STEPS,
  NIGHT_SHIFT_OPERATIONS,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  PRIZE_STATUS_LABEL,
  SPONSORED_PRIZES,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  formatUSD,
  partnershipMailto,
  prizeBriefPath,
  prizePagePath,
} from 'const/prizeSponsorship'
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

const textLink = `py-2 text-moon-gold underline underline-offset-4 ${focusRing}`

const otherWays = [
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
        title="Sponsor a lunar prize"
        description="Sponsor a prize for landing, driving, finding water ice or making power on the Moon, or launch your own. Sponsorships from $10,000."
      />
      <Container>
        <ContentLayout
          header="Sponsor a lunar prize"
          description={
            <p className="max-w-2xl text-lg leading-relaxed text-gray-200">
              MoonDAO runs prizes for what the Moon needs next: safe landings, rovers, water and
              power. Sponsor one of ours, or launch your own with us.
            </p>
          }
          maxWidth="1000px"
        >
          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
            <BookCall location="hero" />
            <a href="#new-prize" className={secondaryButton}>
              Launch your own prize
            </a>
          </div>

          <section className="mt-14" aria-labelledby="prizes">
            <h2 id="prizes" className="text-2xl font-semibold text-white">
              Choose a prize
            </h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-2">
              {SPONSORED_PRIZES.map((prize) => (
                <li
                  key={prize.slug}
                  className="flex flex-col rounded-2xl border border-white/15 p-6"
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-xl font-semibold text-white">{prize.name}</h3>
                    <p
                      className={`shrink-0 text-sm ${
                        prize.status === 'open' ? 'text-moon-gold' : 'text-gray-400'
                      }`}
                    >
                      {PRIZE_STATUS_LABEL[prize.status]}
                    </p>
                  </div>
                  <p className="mt-3 leading-relaxed text-gray-200">For {prize.goal}.</p>
                  <p className="mt-2 leading-relaxed text-gray-400">{prize.why}</p>
                  <div className="mt-auto flex flex-wrap gap-x-6 pt-4">
                    <Link
                      href={prizeBriefPath(prize)}
                      className={textLink}
                      aria-label={`Read the ${prize.name} sponsor brief`}
                      onClick={() =>
                        trackSponsorCtaClick({
                          action: 'open_brief',
                          cta_location: `prize_${prize.slug}`,
                        })
                      }
                    >
                      Read the one-page brief
                    </Link>
                    <Link
                      href={prizePagePath(prize)}
                      className={textLink}
                      aria-label={`See the ${prize.name} prize page`}
                    >
                      See the prize
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-14" aria-labelledby="packages">
            <h2 id="packages" className="text-2xl font-semibold text-white">
              Ways to sponsor
            </h2>
            <p className="mt-3 max-w-prose leading-relaxed text-gray-300">
              The prices are the same for each prize. Every sponsorship is split between the purse
              and the cost of running the prize. {OPERATIONS_COVERS} {NIGHT_SHIFT_OPERATIONS}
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

          <section
            id="new-prize"
            className="mt-14 scroll-mt-24 rounded-2xl border border-white/15 p-6 md:p-8"
            aria-labelledby="new-prize-title"
          >
            <h2 id="new-prize-title" className="text-2xl font-semibold text-white">
              Launch your own prize
            </h2>
            <p className="mt-3 max-w-prose leading-relaxed text-gray-200">
              Is there a problem on the Moon you need solved? We can design and run a new prize
              around it.
            </p>
            <ol className="mt-6 grid gap-6 md:grid-cols-3">
              {NEW_PRIZE_STEPS.map(({ title, detail }, index) => (
                <li key={title}>
                  <h3 className="font-semibold text-white">
                    {index + 1}. {title}
                  </h3>
                  <p className="mt-1 leading-relaxed text-gray-300">{detail}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 max-w-prose leading-relaxed text-gray-300">
              The price depends on the test. You help choose the goal. MoonDAO writes the final
              rules and decides who wins.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <BookCall location="new_prize" />
              <a
                href={partnershipMailto('New prize')}
                className={secondaryButton}
                onClick={() => trackSponsorCtaClick({ action: 'email', cta_location: 'new_prize' })}
              >
                <EnvelopeIcon className="h-5 w-5" aria-hidden="true" />
                Email us your idea
              </a>
            </div>
          </section>

          <section className="mt-14" aria-labelledby="terms">
            <h2 id="terms" className="text-2xl font-semibold text-white">
              Before you decide
            </h2>
            <dl className="mt-6 divide-y divide-white/15 border-y border-white/15">
              {SPONSOR_TERMS.map(({ question, answer, nightShiftNote }) => (
                <div key={question} className="grid gap-2 py-5 md:grid-cols-[2fr_3fr] md:gap-10">
                  <dt className="font-semibold text-white">{question}</dt>
                  <dd className="leading-relaxed text-gray-300">
                    {[answer, nightShiftNote].filter(Boolean).join(' ')}
                  </dd>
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
                href={partnershipMailto('Prize sponsorship')}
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
            <ul className="mt-6 grid gap-8 md:grid-cols-2">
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
