import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import styles from '@/components/home/ActivitySummary.module.css'
import ActivitySummaryCard from '@/components/home/ActivitySummaryCard'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

export default function ThisWeek() {
  return (
    <>
      <WebsiteHead
        title="This week at MoonDAO"
        description="A short summary of the past week: votes, new Citizens, the town hall, jobs and contributions."
      />
      <DirectoryShell
        title="This week at MoonDAO"
        intro="Votes, new Citizens, jobs and contributions from the past seven days."
        artwork="/assets/home-print/city-dusk.webp"
      >
        <ActivitySummaryCard />
        <div className={styles.more}>
          <LinkList
            heading="Find out more"
            items={[
              { title: 'News', note: 'Announcements, essays and every newsletter.', href: '/news' },
              {
                title: 'Town Hall',
                note: 'Our weekly call: when it’s on, recordings and written summaries.',
                href: '/townhall',
              },
            ]}
          />
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
