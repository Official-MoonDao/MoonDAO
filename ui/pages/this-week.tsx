import DirectoryShell from '@/components/directory/DirectoryShell'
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
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
