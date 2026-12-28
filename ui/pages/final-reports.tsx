import ProjectTableABI from 'const/abis/ProjectTable.json'
import { DEFAULT_CHAIN_V5, PROJECT_TABLE_ADDRESSES } from 'const/config'
import type { GetStaticProps } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { getContract, readContract } from 'thirdweb'
import { getRetroCohort } from '@/lib/projectCycle/cycleQuarters'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { serverClient } from '@/lib/thirdweb/serverClient'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectoryShell from '@/components/directory/DirectoryShell'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/nance/FinalReport.module.css'
import FinalReportEditor, { type ReportProject } from '@/components/nance/FinalReportEditor'

const TEMPLATE =
  'https://docs.google.com/document/d/1p8rV9RlvFk6nAJzWh-tvroyPvasjjrvgKpyX8ibGX3I/edit?usp=sharing'

type FinalReportsProps = {
  projects: ReportProject[]
  /** The quarter being reported on, e.g. "Q4 2026". */
  quarterLabel: string
  failed: boolean
}

export default function FinalReportsPage({ projects, quarterLabel, failed }: FinalReportsProps) {
  const router = useRouter()
  useChainDefault()

  return (
    <>
      <WebsiteHead
        title="Final Reports"
        description="Submit the final report for your MoonDAO project: what you did, how it went, and who did the work."
      />
      <DirectoryShell
        title="Final report"
        intro={`For projects from ${quarterLabel}. Say what you did, how it went, and who did the work.`}
        artwork="/assets/home-print/control-land.webp"
      >
        <p className={styles.links}>
          Write it here, or start from our{' '}
          <a href={TEMPLATE} target="_blank" rel="noopener noreferrer">
            Google Doc template
          </a>{' '}
          and import it. <Link href="/project-system-docs">How completing a project works</Link>
        </p>
        {failed ? (
          <DirectoryEmpty
            message="The list of projects didn't load."
            action={{ label: 'Try again', onClick: () => router.reload() }}
          />
        ) : projects.length === 0 ? (
          <DirectoryEmpty message={`There were no projects in ${quarterLabel}.`} />
        ) : (
          <FinalReportEditor projects={projects} />
        )}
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

export const getStaticProps: GetStaticProps<FinalReportsProps> = async () => {
  const { quarter, year } = getRetroCohort()
  const quarterLabel = `Q${quarter} ${year}`

  try {
    const chain = DEFAULT_CHAIN_V5
    const projectTableName = await readContract({
      contract: getContract({
        client: serverClient,
        address: PROJECT_TABLE_ADDRESSES[getChainSlug(chain)],
        chain,
        abi: ProjectTableABI as any,
      }),
      method: 'getTableName',
    })
    const projects = (await queryTable(
      chain,
      `SELECT id, name FROM ${projectTableName} WHERE quarter = ${quarter} AND year = ${year} ORDER BY name`
    )) as ReportProject[]

    return { props: { projects, quarterLabel, failed: false }, revalidate: 60 }
  } catch (error) {
    console.error('Loading projects for final reports failed:', error)
    return { props: { projects: [], quarterLabel, failed: true }, revalidate: 10 }
  }
}
