import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const DISCORD = 'https://moondao.com/discord'

const GROUPS = [
  {
    heading: 'What’s happening',
    items: [
      {
        title: 'News',
        note: 'Announcements, essays and every newsletter.',
        href: '/news',
      },
      {
        title: 'Town Hall',
        note: 'Our weekly call: when it’s on, recordings and written summaries.',
        href: '/townhall',
      },
      {
        title: 'This week at MoonDAO',
        note: 'Votes, new Citizens, jobs and contributions from the past seven days.',
        href: '/this-week',
      },
    ],
  },
  {
    heading: 'How MoonDAO works',
    items: [
      {
        title: 'FAQ',
        note: 'Short answers about MoonDAO, MOONEY, voting and projects.',
        href: '/faq',
      },
      {
        title: 'Documentation',
        note: 'Our mission, how we run projects and how to propose one.',
        href: '/docs',
      },
      {
        title: 'Governance',
        note: 'Who decides what, and how to vote.',
        href: '/governance',
      },
      {
        title: 'Constitution',
        note: 'The rules MoonDAO is run by.',
        href: '/constitution',
      },
      {
        title: 'Roadmap',
        note: 'What we’re working toward.',
        href: '/roadmap',
      },
      {
        title: 'Treasury',
        note: 'What MoonDAO holds, and what comes in and goes out.',
        href: '/treasury',
      },
    ],
  },
  {
    heading: 'For press and builders',
    items: [
      {
        title: 'Press',
        note: 'Coverage, logos and who to contact.',
        href: '/press',
      },
      {
        title: 'Resources',
        note: 'Data, software and communities for people working on space.',
        href: '/resources',
      },
    ],
  },
]

export default function Info() {
  return (
    <>
      <WebsiteHead
        title="Learn about MoonDAO"
        description="News, town halls, documentation, governance and the treasury, in one place."
        image="/assets/MoonDAO-OG.png"
      />
      <DirectoryShell
        title="Learn about MoonDAO"
        intro="What we’re doing, how we decide and where the money goes."
        artwork="/assets/home-print/map-lines.webp"
      >
        {GROUPS.map((group) => (
          <LinkList key={group.heading} {...group} />
        ))}
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Didn’t find it?"
        defaultDescription="Ask in the support channel on our Discord."
        defaultButtonText="Open Discord"
        defaultButtonLink={DISCORD}
        citizenTitle="Didn’t find it?"
        citizenDescription="Ask in the support channel on our Discord."
        citizenButtonText="Open Discord"
        citizenButtonLink={DISCORD}
        isFullwidth
      />
    </>
  )
}
