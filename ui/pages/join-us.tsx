import { GetStaticProps } from 'next'
import {
  FALLBACK_SUBSCRIBER_LABEL,
  SUBSCRIBER_COUNT_REVALIDATE_SECONDS,
} from '@/lib/convert-kit/subscriberLabel'
import { VERIFIED_TOTALS } from '@/lib/home/homeTotals'
import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import styles from '@/components/layout/JoinUs.module.css'
import MailingList from '@/components/layout/MailingList'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

type JoinUsProps = {
  subscriberLabel: string
  citizens: number
}

const CONTENTS = [
  'Mission news, like who we’re sending to space next',
  'Invites to town halls, livestreams and events',
  'New grants and projects, and ways to take part',
]

export default function JoinUs({ subscriberLabel, citizens }: JoinUsProps) {
  const readers = subscriberLabel || FALLBACK_SUBSCRIBER_LABEL

  return (
    <>
      <WebsiteHead
        title="Newsletter"
        description="Space news, event invites and ways to take part in MoonDAO, by email. Free."
      />
      <DirectoryShell
        title="Get our newsletter"
        intro={`Our missions, events and how you can help, by email. It’s free, and ${readers} people read it.`}
        artwork="/assets/home-print/launch-land.webp"
        focus="70% 50%"
        details={
          <div className={styles.signup}>
            <MailingList submitLabel="Subscribe" compact ctaLocation="join_us" />
          </div>
        }
      >
        <section className={styles.group}>
          <h2 className={home.title}>What you’ll get</h2>
          <ul className={styles.points}>
            {CONTENTS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <LinkList
          heading="Who we are"
          note="MoonDAO is the Internet’s Space Program. In 2022 we sent Coby Cotton of Dude Perfect to space. Next, we’re working to fly more of the community."
          items={[
            {
              title: 'Past newsletters',
              note: 'Read one before you sign up.',
              href: '/news',
            },
            {
              title: `Our ${citizens} Citizens`,
              note: 'See who they are and where they live.',
              href: '/network',
            },
            {
              title: 'Discord',
              note: 'Talk with the community.',
              href: 'https://moondao.com/discord',
            },
          ]}
        />
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticProps: GetStaticProps<JoinUsProps> = async () => {
  const { fetchActiveSubscriberLabel } = await import('@/lib/convert-kit/subscriberCount')
  const { readHomeTotals } = await import('@/lib/home/readHomeTotals')
  const [subscriberLabel, totals] = await Promise.all([
    fetchActiveSubscriberLabel(),
    readHomeTotals().catch(() => VERIFIED_TOTALS),
  ])
  return {
    props: { subscriberLabel, citizens: totals.citizens },
    revalidate: SUBSCRIBER_COUNT_REVALIDATE_SECONDS,
  }
}
