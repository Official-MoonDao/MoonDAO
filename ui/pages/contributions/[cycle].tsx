import { GetStaticPaths, GetStaticProps } from 'next'
import Link from 'next/link'
import {
  allContributionCycles,
  getContributionReport,
  type ContributionReport as Report,
} from '@/lib/contributions/reports'
import ContributionReport from '@/components/contribution/ContributionReport'
import styles from '@/components/contribution/Contributions.module.css'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

type ContributionReportPageProps = {
  report: Report
}

export default function ContributionReportPage({ report }: ContributionReportPageProps) {
  return (
    <>
      {/* Reports name contributors and quote their claims: keep them out of
          search. next.config.js also sends X-Robots-Tag for /contributions/*. */}
      <WebsiteHead title={report.title} description={report.lede} robots="noindex, nofollow" />
      <DirectoryShell
        title={report.title}
        longTitle
        intro={report.lede || undefined}
        details={
          <p className={styles.back}>
            <Link href="/contributions" className={home.link}>
              All contributions
            </Link>
          </p>
        }
        artwork="/assets/home-print/control-land.webp"
      >
        <ContributionReport html={report.bodyHtml} footnote={report.footnote} />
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

export const getStaticPaths: GetStaticPaths = async () => {
  return {
    paths: allContributionCycles().map((cycle) => ({ params: { cycle } })),
    fallback: false,
  }
}

export const getStaticProps: GetStaticProps<ContributionReportPageProps> = async ({ params }) => {
  const cycle = typeof params?.cycle === 'string' ? params.cycle : ''
  const report = getContributionReport(cycle)
  if (!report) return { notFound: true }
  return { props: { report } }
}
