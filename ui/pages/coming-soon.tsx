import Link from 'next/link'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import WebsiteHead from '@/components/layout/Head'
import MessagePage from '@/components/layout/MessagePage'

/** Where `FlagProvider` in const/flags.ts sends visitors from a page that isn't public yet. */
export default function ComingSoon() {
  return (
    <>
      <WebsiteHead
        title="Not open yet"
        description="We're still building this page."
        robots="noindex"
      />
      <MessagePage
        title="Not open yet"
        text="We're still building this page."
        actions={
          <>
            <CitizenButton href="/">Go to the homepage</CitizenButton>
            <Link href="/news">Read the news</Link>
          </>
        }
      />
    </>
  )
}
