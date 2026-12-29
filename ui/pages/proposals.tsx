import {
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
  MAX_BUDGET_USD,
  PROJECT_CYCLE,
  PROJECT_SYSTEM_CONFIG,
  PROJECT_TABLE_NAMES,
} from 'const/config'
import {
  PROPOSALS_FILM_UPLOAD_DATE,
  PROPOSALS_FILM_VIMEO_ID,
  proposalsFilm,
} from 'const/proposalsPageContent'
import { GetServerSideProps } from 'next'
import { useLivePhase } from '@/lib/operator/useLivePhase'
import { Project } from '@/lib/project/useProjectData'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { getSubmissionWindowClose } from '@/lib/utils/dates'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ProposalEditor from '@/components/nance/ProposalEditor'
import ProjectFilm from '@/components/project/ProjectFilm'
import styles from '@/components/project/ProjectSystem.module.css'
import ProposalCycleStats from '@/components/project/ProposalCycleStats'

export default function ProposalsPage({ project }: { project?: Project }) {
  useChainDefault()
  const { phase, isIntake } = useLivePhase()
  const submissionsClosed =
    PROJECT_CYCLE.enforceSubmissionDeadline &&
    isIntake &&
    Date.now() >= getSubmissionWindowClose().getTime()
  // Once voting starts, a new proposal joins the next round, and its budget isn't set yet.
  const maxAskUsd = phase === 'senate' || phase === 'member' ? undefined : MAX_BUDGET_USD
  const editor = <ProposalEditor project={project} maxAskUsd={maxAskUsd} />

  return (
    <>
      <WebsiteHead
        title={project ? 'Edit your proposal' : 'Propose a project'}
        description="Submit a proposal to receive financing or special permissions from the MoonDAO community. Get your project funded and bring your space-related ideas to life."
      >
        {PROPOSALS_FILM_VIMEO_ID && (
          <script
            type="application/ld+json"
            key="proposals-film-jsonld"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd({
                '@context': 'https://schema.org',
                '@type': 'VideoObject',
                name: proposalsFilm.name,
                description: proposalsFilm.description,
                thumbnailUrl: `${DEPLOYED_ORIGIN}${proposalsFilm.poster}`,
                ...(PROPOSALS_FILM_UPLOAD_DATE && { uploadDate: PROPOSALS_FILM_UPLOAD_DATE }),
                duration: proposalsFilm.duration,
                embedUrl: `https://player.vimeo.com/video/${PROPOSALS_FILM_VIMEO_ID}`,
              }),
            }}
          />
        )}
      </WebsiteHead>
      <DirectoryShell
        title={project ? 'Edit your proposal' : 'Propose a project'}
        intro={
          project
            ? 'Change your document in Google Docs, import it again, then save.'
            : 'Go from an idea to funding in weeks. Write it up, send it in, and present it to the community.'
        }
        artwork="/assets/home-print/control-land.webp"
      >
        {/* Authors back to change a proposal land straight on the form. */}
        {project ? (
          <div className={styles.form}>{editor}</div>
        ) : (
          <div className={styles.sections}>
            <section className={PROPOSALS_FILM_VIMEO_ID ? styles.intro : undefined}>
              <ProposalCycleStats phase={phase} submissionsClosed={submissionsClosed} />
              <ProjectFilm
                eventPrefix="proposals_film"
                next={{ label: 'Get the template', href: '/proposal-template' }}
              />
            </section>

            <section id="get-template" className={styles.group}>
              <div>
                <p className={styles.stepLabel}>Step 1</p>
                <h2 className={home.title}>Write your proposal</h2>
              </div>
              <div>
                <p className={styles.closing}>
                  The template asks what you&apos;ll make, how it helps settle the Moon, what it
                  costs and who is doing it. Copy it into a Google Doc and fill in every section.
                </p>
                <div className={styles.cta}>
                  <CitizenButton href="/proposal-template">Get the template</CitizenButton>
                  <CitizenButton href={PROJECT_SYSTEM_CONFIG.docsUrl} variant="ghost">
                    Read the rules
                  </CitizenButton>
                </div>
              </div>
            </section>

            <section className={styles.group}>
              <div>
                <p className={styles.stepLabel}>Step 2</p>
                <h2 className={home.title}>Import it and send it</h2>
                <p>
                  When you send it, we also set up a shared wallet for your project. MoonDAO&apos;s
                  signers hold it with you, and moving money takes three signatures.
                </p>
              </div>
              {submissionsClosed ? (
                <p className={styles.closed}>
                  This round is closed to new proposals. You can send one for the next round as soon
                  as the Senate starts voting on this one.
                </p>
              ) : (
                <div className={styles.form}>{editor}</div>
              )}
            </section>

            <section className={styles.group}>
              <div>
                <p className={styles.stepLabel}>Step 3</p>
                <h2 className={home.title}>Present it at Town Hall</h2>
              </div>
              <div>
                <p className={styles.closing}>
                  Town Hall is our weekly live call. Someone from your team has to be there to
                  present the proposal and answer questions.
                </p>
                <div className={styles.cta}>
                  <CitizenButton href="/townhall" variant="ghost">
                    See when the next one is
                  </CitizenButton>
                </div>
              </div>
            </section>
          </div>
        )}
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getServerSideProps: GetServerSideProps = async ({ query }) => {
  const tokenId = query?.tokenId
  if (!tokenId) {
    return {
      props: {},
    }
  }
  // Someone following an edit link must not land on a blank new proposal.
  if (typeof tokenId !== 'string' || !/^\d+$/.test(tokenId)) return { notFound: true }
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const statement = `SELECT * FROM ${PROJECT_TABLE_NAMES[chainSlug]} WHERE id = ${tokenId}`
  const projects = await queryTable(chain, statement)
  const project = projects[0]
  if (!project) return { notFound: true }
  return {
    props: { project },
  }
}
