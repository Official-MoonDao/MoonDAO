import Link from 'next/link'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { Project } from '@/lib/project/useProjectData'

/** The active projects on Projects overview. The page has the heading. */
export default function DashboardActiveProjects({ projects }: { projects: Project[] }) {
  if (projects.length === 0) {
    return <p className="text-gray-300">No projects are active right now.</p>
  }

  return (
    <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => (
        <li key={project.id}>
          <Link
            href={`/project/${project.MDP}`}
            className="block h-full rounded-xl border border-white/10 bg-white/[0.03] p-5 transition-colors hover:border-white/25"
          >
            <h3 className="line-clamp-2 text-lg font-semibold leading-tight text-white">
              {getProjectDisplayName(project)}
            </h3>
            {project.description && (
              <p className="mt-3 line-clamp-4 leading-relaxed text-gray-300">
                {project.description}
              </p>
            )}
          </Link>
        </li>
      ))}
    </ul>
  )
}
