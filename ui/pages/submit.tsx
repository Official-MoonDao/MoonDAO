import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const WAYS = [
  {
    title: 'Propose a project',
    note: 'Ask MoonDAO to fund something you want to build. The Senate and then the members vote on it.',
    href: '/proposals',
  },
  {
    title: 'Submit work you’ve done',
    note: 'For space work you did on your own this quarter. Citizens compare the submissions, and the Senate shares out the rewards.',
    href: '/contributions',
  },
  {
    title: 'Hand in a final report',
    note: 'For funded projects that are finished: what you did, how it went, and who did the work.',
    href: '/final-reports',
  },
]

const GUIDES = [
  {
    title: 'How projects work',
    note: 'Budgets, deadlines, voting and getting paid.',
    href: '/project-system-docs',
  },
  {
    title: 'How rewards work',
    note: 'What counts, who can take part, and how the pool is split.',
    href: '/docs/Reference/Nested-Docs/Community-Rewards',
  },
]

export default function SubmissionPage() {
  useChainDefault()

  return (
    <>
      <WebsiteHead
        title="Submit"
        description="Propose a project for MoonDAO to fund, submit space work you've already done for quarterly rewards, or hand in a project's final report."
      />
      <DirectoryShell
        title="Submit your work"
        longTitle
        intro="Got a plan, or something you’ve already done? Here’s where each one goes."
        artwork="/assets/home-print/control-land.webp"
      >
        <LinkList heading="What have you got?" items={WAYS} />
        <LinkList heading="How it works" items={GUIDES} />
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
