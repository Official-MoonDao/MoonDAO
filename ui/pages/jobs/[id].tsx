import { DEFAULT_CHAIN_V5, JOBS_TABLE_NAMES } from 'const/config'
import { GetStaticPaths, GetStaticProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import {
  deadlinePassed,
  getApplicationDeadline,
  getJobShareUrl,
  isJobOpen,
  JobMetadataEnvelope,
  JobPostingDoc,
  parseJobMetadata,
  stripJobApplicationFields,
} from '@/lib/jobs/jobMetadata'
import { fetchJobPostingDoc } from '@/lib/jobs/jobPostingDoc'
import { buildJobPostingJsonLd, serializeJsonLd } from '@/lib/jobs/jobPostingJsonLd'
import { BoardRole, toBoardRoles } from '@/lib/jobs/jobsBoard'
import { fetchJobById, fetchRelatedJobs } from '@/lib/jobs/jobsTable'
import { attachTeamNames } from '@/lib/marketplace/marketplaceTable'
import {
  buildJobOgImageUrl,
  jobOgFieldsFrom,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from '@/lib/og/preview'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { webHref } from '@/lib/utils/profileLinks'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { Job as JobType } from '@/components/jobs/Job'
import JobApplyPanel from '@/components/jobs/JobApplyPanel'
import JobFacts, { buildJobFacts } from '@/components/jobs/JobFacts'
import styles from '@/components/jobs/JobPage.module.css'
import JobSection, { JobBulletList, JobStepList } from '@/components/jobs/JobSection'
import RoleList from '@/components/jobs/RoleList'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ShareButtons from '@/components/layout/ShareButtons'
import MarkdownWithTOC from '@/components/nance/MarkdownWithTOC'

type JobDetailProps = {
  /** `contactInfo` is left empty: how to apply is for Citizens, who load it themselves. */
  job: JobType
  metadata: JobMetadataEnvelope
  doc: JobPostingDoc | null
  team: { id: number; name: string; image: string; href: string } | null
  relatedRoles: BoardRole[]
  /** When the page was built, so the server and browser agree on what has closed. */
  builtAt: number
}

const JOBS_TABLE = JOBS_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]

export default function JobDetail({
  job,
  metadata,
  doc,
  team,
  relatedRoles,
  builtAt,
}: JobDetailProps) {
  const { citizen, isLoading: citizenLoading } = useContext(CitizenContext)
  const isCitizen = Boolean(citizen)
  useChainDefault()

  // Pages Router reuses this component across /jobs/[id] navigations, so a
  // fetched doc is tagged with its CID and ignored once the route moves on.
  const [clientDoc, setClientDoc] = useState<{ cid: string; doc: JobPostingDoc } | null>(null)
  const fullPosting = clientDoc && clientDoc.cid === metadata.cid ? clientDoc.doc : doc
  const posting = isCitizen ? fullPosting : stripJobApplicationFields(fullPosting)

  // ISR ships a guest-safe doc (apply sections already stripped). Citizens load
  // the full IPFS posting so how-to-apply stays off the public HTML. Guests only
  // retry when the server missed the body entirely, and that retry is stripped.
  useEffect(() => {
    const cid = metadata.cid
    if (!cid || (!isCitizen && doc)) return
    let cancelled = false
    fetchJobPostingDoc(cid).then((loaded) => {
      if (!cancelled && loaded) {
        const next = isCitizen ? loaded : stripJobApplicationFields(loaded)
        if (next) setClientDoc({ cid, doc: next })
      }
    })
    return () => {
      cancelled = true
    }
  }, [doc, metadata.cid, isCitizen])

  const contact = useTablelandQuery(
    isCitizen ? `SELECT contactInfo FROM ${JOBS_TABLE} WHERE id = ${job.id}` : null
  )
  const applyUrl = isCitizen
    ? fullPosting?.applyUrl || contact.data?.[0]?.contactInfo || undefined
    : undefined

  const [now, setNow] = useState(builtAt)
  useEffect(() => setNow(Math.floor(Date.now() / 1000)), [])

  const deadline = getApplicationDeadline(metadata, job.endTime)
  const closed = !isJobOpen(job, now) || Boolean(deadline && deadlinePassed(deadline, now))
  const summary = posting?.summary || job.description
  const facts = buildJobFacts({
    envelope: metadata,
    doc: posting,
    deadline,
    postedAt: job.timestamp,
    closed,
    now,
  })
  const links = (posting?.links ?? [])
    .map((link) => ({ label: link.label, href: webHref(link.url) }))
    .filter((link) => link.href)

  const jsonLd = buildJobPostingJsonLd({
    job,
    envelope: metadata,
    doc: posting,
    teamName: team?.name,
  })

  return (
    <>
      <Head
        title={job.title}
        secondaryTitle={team?.name ? `${team.name} · MoonDAO Jobs` : 'MoonDAO Jobs'}
        description={summary}
        image={buildJobOgImageUrl(
          jobOgFieldsFrom({ job, envelope: metadata, doc: posting, teamName: team?.name })
        )}
        imageWidth={OG_IMAGE_WIDTH}
        imageHeight={OG_IMAGE_HEIGHT}
      >
        <script
          type="application/ld+json"
          key="job-posting-jsonld"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      </Head>
      <DirectoryShell
        title={job.title}
        longTitle
        artwork="/assets/home-print/foil-lines.webp"
        details={
          <div className={styles.details}>
            {team && (
              <Link href={team.href} className={styles.team}>
                {team.image && (
                  <Image
                    src={getIPFSGateway(team.image)}
                    alt=""
                    width={36}
                    height={36}
                    unoptimized
                  />
                )}
                {team.name}
              </Link>
            )}
            <JobApplyPanel
              applyUrl={applyUrl}
              canApply={isCitizen}
              loading={citizenLoading || (isCitizen && !applyUrl && contact.isLoading)}
              failed={Boolean(contact.error)}
              closed={closed}
            />
          </div>
        }
      >
        <div className={styles.columns}>
          <aside className={styles.aside} aria-label="About this role">
            <JobFacts facts={facts} />
            <ShareButtons
              url={getJobShareUrl(job)}
              text={`${job.title} at ${team?.name ?? 'MoonDAO'}`}
            />
          </aside>

          <div className={styles.text}>
            {summary && <p className={styles.summary}>{summary}</p>}
            {posting?.body && (
              <div>
                <MarkdownWithTOC body={posting.body} />
              </div>
            )}

            {posting?.responsibilities?.length ? (
              <JobSection id="responsibilities" header="What you'll own">
                <JobBulletList items={posting.responsibilities} />
              </JobSection>
            ) : null}

            {posting?.requirements?.length ? (
              <JobSection id="requirements" header="What we're looking for">
                <JobBulletList items={posting.requirements} />
              </JobSection>
            ) : null}

            {posting?.niceToHave?.length ? (
              <JobSection id="nice-to-have" header="Nice to have">
                <JobBulletList items={posting.niceToHave} />
              </JobSection>
            ) : null}

            {posting?.successCriteria?.length ? (
              <JobSection id="success" header="What success looks like">
                <JobBulletList items={posting.successCriteria} />
              </JobSection>
            ) : null}

            {posting?.whatWeOffer?.length ? (
              <JobSection id="what-we-offer" header="What we give you">
                <JobBulletList items={posting.whatWeOffer} />
              </JobSection>
            ) : null}

            {posting?.skills?.length ? (
              <JobSection id="skills" header="Skills">
                <p>{posting.skills.join(', ')}</p>
              </JobSection>
            ) : null}

            {posting?.applicationRequirements?.length ? (
              <JobSection id="how-to-apply" header="How to apply">
                <JobBulletList items={posting.applicationRequirements} />
              </JobSection>
            ) : null}

            {posting?.hiringProcess?.length ? (
              <JobSection id="process" header="Hiring process">
                <JobStepList steps={posting.hiringProcess} />
              </JobSection>
            ) : null}

            {links.length > 0 && (
              <JobSection id="links" header="Worth reading before you apply">
                <ul className={styles.links}>
                  {links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={home.link}
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </JobSection>
            )}
          </div>
        </div>

        <section id="related" className={styles.more}>
          {relatedRoles.length > 0 && (
            <>
              <h2 className={home.title}>Other open roles</h2>
              <RoleList roles={relatedRoles} />
            </>
          )}
          <CitizenButton href="/jobs" variant="link">
            See all jobs
          </CitizenButton>
        </section>
      </DirectoryShell>

      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: [],
  fallback: 'blocking',
})

export const getStaticProps: GetStaticProps<JobDetailProps> = async ({ params }) => {
  const chain = DEFAULT_CHAIN_V5
  const id = Number(params?.id)

  if (!Number.isInteger(id) || id < 0) {
    return { notFound: true }
  }

  try {
    const job = await fetchJobById(chain, id)
    if (!job) return { notFound: true, revalidate: 60 }

    const metadata = parseJobMetadata(job.metadata)

    // Everything below is best-effort: a slow gateway or degraded RPC should
    // narrow the page, not 500 it.
    const [doc, team, relatedRoles] = await Promise.all([
      fetchJobPostingDoc(metadata.cid),
      loadTeamSummary(chain, job.teamId),
      loadRelatedRoles(chain, job),
    ])

    return {
      props: {
        job: { ...job, contactInfo: '' },
        metadata,
        // Apply instructions stay off the public ISR payload / View Source.
        // Citizens re-fetch the full IPFS document in the browser.
        doc: stripJobApplicationFields(doc),
        team,
        relatedRoles,
        builtAt: Math.floor(Date.now() / 1000),
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error(`Failed to build job page ${id}:`, error)
    // An outage is not a missing job. On a rebuild, the last good page stays up.
    throw error
  }
}

async function loadRelatedRoles(chain: any, job: JobType) {
  try {
    return toBoardRoles(await attachTeamNames(chain, await fetchRelatedJobs(chain, job)))
  } catch (error) {
    console.error(`Failed to load other roles for job ${job.id}:`, error)
    return []
  }
}

async function loadTeamSummary(chain: any, teamId: number) {
  try {
    const { loadOwnerSummary } = await import('@/lib/project/ownerSummary')
    const owner = await loadOwnerSummary(chain, teamId)
    if (!owner) return null
    return { id: owner.id, name: owner.name, image: owner.image, href: owner.href }
  } catch (error) {
    console.error(`Failed to load team ${teamId} for job page:`, error)
    return null
  }
}
