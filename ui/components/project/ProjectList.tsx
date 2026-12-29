import { getProposalVideoUrl } from 'const/proposalVideos'
import Link from 'next/link'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { projectSummary, projectTitle, wasCompleted } from '@/lib/project/projectListing'
import type { Project } from '@/lib/project/useProjectData'
import styles from './ProjectList.module.css'

/** Projects to read about. Voting and allocating use `ProjectCard`. */
export default function ProjectList({
  projects,
  heading: Heading = 'h2',
}: {
  projects: Project[]
  heading?: 'h2' | 'h3'
}) {
  return (
    <ul className={styles.list}>
      {projects.map((project) => {
        const summary = projectSummary(project.description)
        const notApproved = Number(project.active) !== PROJECT_ACTIVE && !wasCompleted(project)
        const videoUrl = getProposalVideoUrl(project.MDP)
        // Reports stored with the project are shown on its own page.
        const reportUrl = project.finalReportIPFS
          ? `/project/${project.MDP}`
          : project.finalReportLink
        return (
          <li key={project.id} className={styles.row}>
            <Heading className={styles.title}>
              <Link href={`/project/${project.MDP}`}>{projectTitle(project.name)}</Link>
            </Heading>
            <p className={styles.meta}>
              MDP-{project.MDP}
              {notApproved && ', not approved'}
            </p>
            {summary && <p className={styles.about}>{summary}</p>}
            {(reportUrl || videoUrl) && (
              <p className={styles.links}>
                {reportUrl &&
                  (project.finalReportIPFS ? (
                    <Link href={reportUrl}>Final report</Link>
                  ) : (
                    <a href={reportUrl} target="_blank" rel="noopener noreferrer">
                      Final report
                    </a>
                  ))}
                {videoUrl && (
                  <a href={videoUrl} target="_blank" rel="noopener noreferrer">
                    Watch presentation
                  </a>
                )}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
