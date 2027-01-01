import Link from 'next/link'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import WebsiteHead from '@/components/layout/Head'
import MessagePage from '@/components/layout/MessagePage'

/** Kit sends people here after they sign up for the newsletter. */
export default function AlmostThere() {
  return (
    <>
      <WebsiteHead
        title="Check your email"
        description="Open the link in our email to confirm your newsletter subscription."
        robots="noindex"
      />
      <MessagePage
        title="Check your email"
        text="Open the link we sent you to confirm your subscription. If you can't find it, look in your spam folder and the Promotions tab."
        actions={
          <>
            <CitizenButton href="/">Go to the homepage</CitizenButton>
            <Link href="/join-us">Sign up again</Link>
          </>
        }
      />
    </>
  )
}
