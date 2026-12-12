import { EnvelopeIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import WebsiteHead from '@/components/layout/Head'

const inbox = 'info@moondao.com'
const opportunities = [
  {
    title: 'Run a lunar mission lab',
    description:
      'Bring a question your students or early-career engineers can investigate with public data. For example, which landing sites have enough daylight for a rover to complete its first traverse?',
    scope:
      'Discuss a workshop, a review with practitioners and a short briefing your cohort can share.',
    example: 'Explore the Lunar Ledger project',
    href: '/project/274',
    action: 'Discuss a mission lab',
  },
  {
    title: 'Support hands-on training',
    description:
      'Help students or aspiring space professionals get access to training they could not otherwise afford.',
    scope:
      'Bring a training opportunity or a scholarship budget. We can discuss eligibility, selection and how to report outcomes.',
    example: 'See a training scholarship project',
    href: '/project/276',
    action: 'Discuss training',
  },
  {
    title: 'Sponsor a lunar challenge',
    description:
      'Support a public milestone like a commercial rover leaving its lander and driving at least 10 metres on the Moon.',
    scope:
      'Tell us which capability matters to your organization. Prize funding and program delivery are separate. Sponsorship gives no control over the result.',
    example: 'Explore First Tracks',
    href: '/deprize/arb/2',
    action: 'Discuss sponsorship',
  },
]

function inquiryLink(topic: string) {
  const subject = `MoonDAO partnership: ${topic}`
  const body = [
    'Organization:',
    'Who this is for:',
    'Outcome we want:',
    'Target dates:',
    'Budget range or in-kind support (optional):',
  ].join('\r\n')
  return `mailto:${inbox}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export default function Partnerships() {
  return (
    <>
      <WebsiteHead
        title="Partner with MoonDAO"
        description="Explore lunar research workshops, training scholarships and prize sponsorship with MoonDAO."
      />
      <Container>
        <ContentLayout
          header="Partner with MoonDAO"
          description="For universities, companies and foundations. Tell us what you want your students, team or community to accomplish. You don’t need a wallet or membership to start a conversation."
          maxWidth="1000px"
        >
          <div className="divide-y divide-white/15 border-y border-white/15">
            {opportunities.map(({ title, description, scope, href, example, action }) => (
              <section
                key={title}
                className="grid items-start gap-5 py-8 md:grid-cols-[1fr_auto] md:gap-10"
              >
                <div className="max-w-prose space-y-3">
                  <h2 className="text-2xl font-semibold text-white">{title}</h2>
                  <p className="leading-relaxed text-gray-200">{description}</p>
                  <p className="leading-relaxed text-gray-300">{scope}</p>
                  <Link
                    href={href}
                    className="inline-block py-2 text-moon-gold underline underline-offset-4"
                  >
                    {example}
                  </Link>
                </div>
                <a
                  href={inquiryLink(title)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/30 px-5 py-3 font-medium text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-moon-gold md:w-64"
                >
                  <EnvelopeIcon className="h-5 w-5" aria-hidden="true" />
                  {action}
                </a>
              </section>
            ))}
          </div>
          <p className="my-8 max-w-prose leading-relaxed text-gray-300">
            The discussion buttons open email drafts. You can also write to{' '}
            <a className="text-white underline" href={`mailto:${inbox}`}>
              {inbox}
            </a>{' '}
            with your audience, goal and timing. Please leave out confidential information.
          </p>
        </ContentLayout>
      </Container>
      <ExpandedFooter hasCallToAction={false} isFullwidth={false} />
    </>
  )
}
