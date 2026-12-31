// The machines of one kind, for a kind that has no race yet. A kind with a race opens
// SharedGoalPanel instead.
import { ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { PROJECT_TYPE_LABEL } from '@/lib/lunar-atlas/display'
import type { TechTree } from '@/lib/lunar-atlas/selectors'
import type { Organization } from '@/lib/lunar-atlas/types'
import b from '@/components/moonbase/BasePanel.module.css'

type TechTreePanelProps = {
  tree: TechTree
  organizations: Organization[]
  onClose: () => void
  onSelectProject: (id: string) => void
}

export default function TechTreePanel({
  tree,
  organizations,
  onClose,
  onSelectProject,
}: TechTreePanelProps) {
  const orgMap = new Map(organizations.map((o) => [o.id, o]))

  return (
    <>
      <div className={b.head}>
        <h2 className={b.question}>{PROJECT_TYPE_LABEL[tree.category]}</h2>
        <button type="button" className={b.icon} onClick={onClose} aria-label="Close">
          <XMarkIcon aria-hidden strokeWidth={2} />
        </button>
      </div>
      <div className={b.scroll}>
        <p className={b.facts}>There is no race for these yet. Tap one to see it.</p>
        <ul className={`${b.races} ${b.moreRaces}`}>
          {tree.projects.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                className={`${b.race} ${b.plain}`}
                onClick={() => onSelectProject(project.id)}
              >
                <span className={b.raceWords}>
                  <b>{project.name}</b>
                  <span>{orgMap.get(project.orgId)?.name ?? project.orgId}</span>
                </span>
                <ChevronRightIcon className={b.go} aria-hidden strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
