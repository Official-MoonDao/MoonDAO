import type { DashboardEvent, DashboardProps } from '@/lib/dashboard/types'
import RecentActivity, { recentActivity } from '@/components/home/RecentActivity'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import d from './Dashboard.module.css'

const ACTIVITY_SHOWN = 3

function NextEvent({ event }: { event: DashboardEvent }) {
  const start = new Date(event.startAt)
  return (
    <a href={event.url} target="_blank" rel="noreferrer" className={d.event}>
      <span className={d.date} aria-hidden>
        <span>{start.toLocaleDateString(undefined, { month: 'short' })}</span>
        <span className={d.day}>{start.getDate()}</span>
      </span>
      <span className="min-w-0">
        <span className={d.eventName}>{event.name}</span>
        <span className={d.eventTime}>
          {start.toLocaleString(undefined, {
            weekday: 'long',
            hour: 'numeric',
            minute: '2-digit',
            timeZoneName: 'short',
          })}
        </span>
        <span className={d.eventCta}>RSVP</span>
      </span>
    </a>
  )
}

/** The next event and the latest few things to happen, with the week in full one click away. */
export default function WhatsNew({
  nextEvent,
  ...sources
}: Pick<
  DashboardProps,
  'nextEvent' | 'newestCitizens' | 'newestTeams' | 'newestJobs' | 'newestListings'
>) {
  return (
    <section data-cta-location="dashboard-whats-new">
      <h2 className={styles.title}>What&apos;s new</h2>
      {nextEvent && <NextEvent event={nextEvent} />}
      <RecentActivity items={recentActivity(sources, ACTIVITY_SHOWN)} />
      <CitizenButton href="/this-week" variant="link" className="mt-3">
        See the whole week
      </CitizenButton>
    </section>
  )
}
