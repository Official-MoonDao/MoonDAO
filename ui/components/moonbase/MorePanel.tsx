import { ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useId } from 'react'
import { LAYOUT_NOTE, SCALE_NOTE } from '@/lib/lunar-atlas/display'
import type { Organization, Project } from '@/lib/lunar-atlas/types'
import Fold from './Fold'
import { RaceButton, type RaceEntry } from './StartPanel'
import b from './BasePanel.module.css'

/** The races without a prize yet, one company at a time, and the rest of Moon Base Zero. */
export default function MorePanel({
  races,
  onSelect,
  onHover,
  organizations,
  projects,
  orgId,
  onOrg,
  onSelectProject,
  onClose,
}: {
  races: RaceEntry[]
  onSelect: (raceId: string) => void
  onHover: (raceId: string | null) => void
  organizations: Organization[]
  projects: Project[]
  /** The one company shown on the base, or null for everyone. */
  orgId: string | null
  onOrg: (orgId: string | null) => void
  onSelectProject: (projectId: string) => void
  onClose: () => void
}) {
  const selectId = useId()
  const fleet = orgId ? projects.filter((project) => project.orgId === orgId) : []
  return (
    <>
      <div className={b.head}>
        <h2 className={b.question}>More to explore</h2>
        <button type="button" className={b.icon} onClick={onClose} aria-label="Close">
          <XMarkIcon aria-hidden strokeWidth={2} />
        </button>
      </div>
      <div className={b.scroll}>
        <p className={b.facts}>
          These races don&apos;t have a prize yet. Predicting is still free.
        </p>
        <ul className={`${b.races} ${b.moreRaces}`}>
          {races
            .filter((race) => !race.onLadder)
            .map((race) => (
              <li key={race.raceId}>
                <RaceButton race={race} onSelect={onSelect} onHover={onHover} />
              </li>
            ))}
        </ul>

        <h3 className={b.sub}>
          <label htmlFor={selectId}>Show one company&apos;s machines</label>
        </h3>
        <select
          id={selectId}
          className={b.select}
          value={orgId ?? ''}
          onChange={(event) => onOrg(event.target.value || null)}
        >
          <option value="">Everyone</option>
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </select>
        {fleet.length > 0 && (
          <ul className={`${b.races} ${b.moreRaces}`}>
            {fleet.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className={`${b.race} ${b.plain}`}
                  onClick={() => onSelectProject(project.id)}
                >
                  <span className={b.raceWords}>
                    <b>{project.name}</b>
                  </span>
                  <ChevronRightIcon className={b.go} aria-hidden strokeWidth={2} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <h3 className={b.sub}>Build your own</h3>
        <div className={b.links}>
          <Link href="/moonbase/mine" className={b.text}>
            Start a base
          </Link>
          <Link href="/moonbase/leaderboard" className={b.text}>
            See the best ones
          </Link>
        </div>

        <div className={b.folds}>
          <Fold title="How real is this base?">
            <p>{LAYOUT_NOTE}</p>
            <p>{SCALE_NOTE}</p>
            <a
              href="/moonbase/ATTRIBUTION.md"
              target="_blank"
              rel="noopener noreferrer"
              className={b.text}
            >
              Model and terrain credits
            </a>
          </Fold>
        </div>
      </div>
    </>
  )
}
