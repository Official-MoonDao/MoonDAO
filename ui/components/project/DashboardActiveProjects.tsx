import Link from 'next/link'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { Project } from '@/lib/project/useProjectData'
import styles from './ProjectSystem.module.css'

/** The active projects on Projects overview. The page has the heading. */
export default function DashboardActiveProjects({ projects }: { projects: Project[] }) {
  if (projects.length === 0) return <p>No projects are active right now.</p>

  return (
    <ul className={styles.rows}>
      {projects.map((project) => (
        <li key={project.id} className={styles.project}>
          <h3>
            <Link href={`/project/${project.MDP}`}>{getProjectDisplayName(project)}</Link>
          </h3>
          {project.description && <p>{project.description}</p>}
        </li>
      ))}
    </ul>
  )
}
