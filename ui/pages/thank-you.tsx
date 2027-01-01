import Link from 'next/link'
import { useRouter } from 'next/router'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import WebsiteHead from '@/components/layout/Head'
import MessagePage from '@/components/layout/MessagePage'

const CITIZEN_HREF =
  'https://moondao.com/citizen?utm_source=kit&utm_medium=web&utm_campaign=confirm&utm_content=thank-you'

function isNewsletterThankYou(flow: string | string[] | undefined): boolean {
  if (Array.isArray(flow)) return flow.includes('newsletter') || flow.length === 0
  if (!flow) return true
  return flow === 'newsletter'
}

/** Where the newsletter's confirmation link leads, and `?flow=` for forms that are not the newsletter. */
export default function ThankYou() {
  const router = useRouter()
  const newsletter = !router.isReady || isNewsletterThankYou(router.query.flow)

  if (!newsletter) {
    return (
      <>
        <WebsiteHead
          title="Thank you"
          description="We've received your response and will be in touch soon."
          robots="noindex"
        />
        <MessagePage
          title="Thank you"
          text="We've received your response. Our team will read it and get back to you soon."
          actions={
            <>
              <CitizenButton href="/">Go to the homepage</CitizenButton>
              <Link href="/network">Meet our Citizens and Teams</Link>
            </>
          }
        />
      </>
    )
  }

  return (
    <>
      <WebsiteHead
        title="You're confirmed"
        description="You're confirmed. Welcome to MoonDAO."
        robots="noindex"
      />
      <MessagePage
        title="You're confirmed. Welcome to MoonDAO."
        text="You'll get our newsletter by email. To take part yourself, become a Citizen."
        actions={
          <>
            <CitizenButton href={CITIZEN_HREF}>Become a Citizen</CitizenButton>
            <Link href="/">Go to the homepage</Link>
          </>
        }
      />
    </>
  )
}
