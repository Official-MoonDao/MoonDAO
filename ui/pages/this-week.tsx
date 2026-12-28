import Link from 'next/link'
import ActivitySummaryCard from '@/components/home/ActivitySummaryCard'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const linkClass = 'text-blue-300 underline underline-offset-4 hover:text-blue-200'

export default function ThisWeekPage() {
  return (
    <>
      <WebsiteHead
        title="This Week at MoonDAO"
        description="A short summary of the past week across MoonDAO: votes, new Citizens, the town hall, jobs and contributions."
      />
      <section className="mt-5 flex w-full animate-fadeIn flex-col items-start justify-start">
        <Container>
          <ContentLayout
            header="This Week at MoonDAO"
            maxWidth="860px"
            description={
              <p className="text-sm md:text-base text-white/60">
                For more, read the{' '}
                <Link href="/news" className={linkClass}>
                  news
                </Link>{' '}
                or catch up on the{' '}
                <Link href="/townhall" className={linkClass}>
                  town hall
                </Link>
                .
              </p>
            }
            preFooter={<NoticeFooter />}
          >
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
              <ActivitySummaryCard />
            </div>
          </ContentLayout>
        </Container>
      </section>
    </>
  )
}
