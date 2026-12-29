import { PROJECT_SYSTEM_CONFIG } from 'const/config'
import { PROPOSALS_FILM_VIMEO_ID } from 'const/proposalsPageContent'
import { GetStaticProps } from 'next'
import Link from 'next/link'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { enrichProjectNames } from '@/lib/project/enrichProjectNames'
import { excludeNonProjectProposals } from '@/lib/project/excludeNonProjectProposals'
import { Project } from '@/lib/project/useProjectData'
import queryTable from '@/lib/tableland/queryTable'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import DashboardActiveProjects from '@/components/project/DashboardActiveProjects'
import ProjectFilm from '@/components/project/ProjectFilm'
import styles from '@/components/project/ProjectSystem.module.css'
import ProposalJourney from '@/components/project/ProposalJourney'

// Rules that hold every quarter. Dates and amounts change, so they live on
// /proposals, driven by PROJECT_CYCLE in const/config.
const SCHEDULE = [
  { when: 'Every quarter', what: 'A new round of funding' },
  { when: 'Second Thursday', what: 'Proposals are due' },
  { when: 'Third Thursday', what: 'The Senate votes, then members do' },
]

const FUND = [
  {
    title: 'Research and open data',
    body: 'Studies, simulations and datasets that anyone can build on.',
  },
  {
    title: 'Tools and software',
    body: 'Code, protocols and designs that other projects can reuse.',
  },
  {
    title: 'Hardware and tests',
    body: 'Prototypes and experiments with results people can inspect.',
  },
]

const FUNDING = [
  {
    title: 'A pot that grows with the treasury',
    body: "Each round's pot is 3% of MoonDAO's liquid funds. As the treasury grows, so does the pot.",
  },
  {
    title: 'Up to a quarter of the pot for each winner',
    body: 'A funded project gets what it asked for, up to a quarter of the pot. It arrives at the start, in USDC.',
  },
  {
    title: 'A reward for finishing',
    body: 'At the end of the quarter, members share out the rest of the pot between completed projects. They also earn MOONEY, locked for four years.',
  },
]

const MAX_ACTIVE_SHOWN = 6

type ProjectsOverviewProps = {
  /** Null when they couldn't be loaded. */
  currentProjects: Project[] | null
}

export default function ProjectsOverview({ currentProjects }: ProjectsOverviewProps) {
  return (
    <>
      <WebsiteHead
        title="MoonDAO Project System"
        description="Quarterly community grants for work that helps settle the Moon. See how projects are proposed, voted on and funded."
        image="/assets/MoonDAO-OG.png"
      />
      <DirectoryShell
        title="Fund the work that settles the Moon"
        longTitle
        intro="Every quarter, MoonDAO members choose up to three projects to fund: research, tools and hardware that bring a lunar settlement closer."
        details={
          <div className={styles.cta}>
            <CitizenButton href="/proposals">Propose a project</CitizenButton>
            <CitizenButton href="/projects" variant="ghost">
              See all projects
            </CitizenButton>
          </div>
        }
        artwork="/assets/home-print/launch-land.webp"
      >
        <div className={styles.sections}>
          <section className={PROPOSALS_FILM_VIMEO_ID ? styles.intro : undefined}>
            <div>
              <h2 className={home.title}>From idea to funding in weeks</h2>
              <dl className={`${styles.facts} ${styles.more}`}>
                {SCHEDULE.map(({ when, what }) => (
                  <div key={when}>
                    <dt>{when}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
              <p className={styles.more}>
                <CitizenButton href="/proposals" variant="link">
                  See this round&apos;s dates and budget
                </CitizenButton>
              </p>
            </div>
            <ProjectFilm
              eventPrefix="projects_overview_film"
              next={{ label: 'Propose a project', href: '/proposals' }}
            />
          </section>

          <section className={styles.group}>
            <div>
              <h2 className={home.title}>What we fund</h2>
              <p>Work that leaves something others can see, use and build on.</p>
            </div>
            <ul className={styles.rows}>
              {FUND.map(({ title, body }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={`${home.title} ${styles.sectionTitle}`}>How it works</h2>
            <ProposalJourney />
          </section>

          <section className={styles.group}>
            <div>
              <h2 className={home.title}>How funding works</h2>
              <p>
                <CitizenButton href={PROJECT_SYSTEM_CONFIG.docsUrl} variant="link">
                  Read the full rules
                </CitizenButton>
              </p>
            </div>
            <ul className={styles.rows}>
              {FUNDING.map(({ title, body }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.group}>
            <div>
              <h2 className={home.title}>Active projects</h2>
              <p>
                <CitizenButton href="/projects" variant="link">
                  See all projects
                </CitizenButton>
              </p>
            </div>
            {currentProjects ? (
              <DashboardActiveProjects projects={currentProjects} />
            ) : (
              <p>
                Active projects didn&apos;t load. Reload the page, or{' '}
                <Link href="/projects" className={styles.inlineLink}>
                  see every project
                </Link>
                .
              </p>
            )}
          </section>

          <section>
            <h2 className={home.title}>Have an idea?</h2>
            <p className={`${styles.closing} ${styles.more}`}>
              It doesn&apos;t have to be finished. Talk it over in Discord first, or start on the
              template.
            </p>
            <div className={styles.cta}>
              <CitizenButton href="/proposal-template">Open the template</CitizenButton>
              <CitizenButton href="https://moondao.com/discord" variant="ghost">
                Join Discord
              </CitizenButton>
            </div>
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticProps: GetStaticProps = async () => {
  try {
    const { DEFAULT_CHAIN_V5, PROJECT_TABLE_NAMES } = await import('const/config')
    const { getChainSlug } = await import('@/lib/thirdweb/chain')

    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    const statement = `SELECT * FROM ${PROJECT_TABLE_NAMES[chainSlug]}`
    const projects = await queryTable(chain, statement)

    const currentProjects = []

    if (projects && projects.length > 0) {
      for (let i = 0; i < projects.length; i++) {
        if (projects[i] && projects[i].active == PROJECT_ACTIVE) {
          currentProjects.push(projects[i])
        }
      }
    }

    const fundedProjects = await excludeNonProjectProposals(currentProjects)
    await enrichProjectNames(fundedProjects)

    fundedProjects.sort((a, b) => {
      if (a.eligible === b.eligible) return 0
      return a.eligible ? 1 : -1
    })

    return {
      props: {
        currentProjects: fundedProjects.reverse().slice(0, MAX_ACTIVE_SHOWN),
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error('Error fetching projects:', error)
    return {
      props: {
        currentProjects: null,
      },
      // The page hides the list when it's empty, so a failed read shouldn't stick.
      revalidate: 10,
    }
  }
}
