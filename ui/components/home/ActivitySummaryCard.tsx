import Link from 'next/link'
import type { ReactNode } from 'react'
import useSWR from 'swr'
import { ACTIVITY_SUMMARY_VERSION } from '@/lib/activity-summary/prompt'
import type {
  ActivitySummary,
  ActivitySummarySection,
  SectionKind,
  SummaryLink,
} from '@/lib/activity-summary/prompt'
import directory from '@/components/directory/Directory.module.css'
import DirectoryImage from '@/components/directory/DirectoryImage'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './ActivitySummary.module.css'

/** `featured` is for a section about something that isn't new this week. */
const HEADINGS: Record<SectionKind, { new: string; featured?: string }> = {
  governance: { new: 'Votes and proposals', featured: 'Project spotlight' },
  events: { new: 'Coming up' },
  townhall: { new: 'Town Hall' },
  citizens: { new: 'New Citizens' },
  citizenSpotlight: { new: 'Citizen spotlight' },
  teams: { new: 'New Teams', featured: 'Team spotlight' },
  jobs: { new: 'New jobs', featured: 'Job spotlight' },
  marketplace: { new: 'New in the marketplace', featured: 'Marketplace spotlight' },
  contributions: { new: 'Contributions' },
}

class RequestError extends Error {
  constructor(readonly status: number) {
    super(`Activity summary request failed: ${status}`)
  }
}

async function fetchSummary(url: string): Promise<ActivitySummary> {
  const res = await fetch(url)
  if (!res.ok) throw new RequestError(res.status)
  return res.json()
}

function formatDate(iso: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-US', options)
}

const DAY: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }
const EVENT_TIME: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
}

function Row({ link }: { link: SummaryLink }) {
  const detail = [link.startAt && formatDate(link.startAt, EVENT_TIME), link.detail]
    .filter(Boolean)
    .join(', ')
  const content: ReactNode = (
    <>
      {link.image && (
        <span className={styles.picture}>
          <DirectoryImage src={link.image} name={link.label} sizes="2.75rem" />
        </span>
      )}
      <span className={styles.words}>
        <span className={styles.name}>{link.label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
    </>
  )
  if (link.href.startsWith('http')) {
    return (
      <a href={link.href} target="_blank" rel="noopener noreferrer" className={styles.link}>
        {content}
      </a>
    )
  }
  return (
    <Link href={link.href} className={styles.link}>
      {content}
    </Link>
  )
}

function Section({ section }: { section: ActivitySummarySection }) {
  const heading = HEADINGS[section.kind]
  // With proposals to vote on, the section links once, to the vote page.
  const vote =
    section.kind === 'governance' && !section.spotlight && section.links[0]?.href === '/projects'
      ? section.links[0]
      : null

  return (
    <li className={styles.section}>
      <h2 className={home.title}>{(section.spotlight && heading.featured) || heading.new}</h2>
      <div>
        <p className={styles.summary}>{section.summary}</p>
        {vote ? (
          <CitizenButton href={vote.href} className={styles.vote}>
            {vote.label}
          </CitizenButton>
        ) : (
          section.links.length > 0 && (
            <ul className={styles.links}>
              {section.links.map((link) => (
                <li key={`${link.href}-${link.label}`}>
                  <Row link={link} />
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </li>
  )
}

function Waiting() {
  return (
    <div role="status">
      <p className={styles.note}>Getting this week’s summary. This can take up to a minute.</p>
      <div className={directory.waiting} aria-hidden>
        {[0, 1, 2].map((row) => (
          <div key={row} className={styles.section}>
            <span className={styles.bar} />
            <div>
              <div className={styles.bar} />
              <div className={styles.bar} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** AI summary of the past week, section by section. The body of /this-week. */
export default function ActivitySummaryCard() {
  const { data, error, isLoading, mutate } = useSWR(
    `/api/activity-summary?v=${ACTIVITY_SUMMARY_VERSION}`,
    fetchSummary,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  )

  if (isLoading) return <Waiting />

  if (!data?.sections?.length) {
    // 503 is the server saying there is no summary. Anything else is a failed read.
    const failed = error && !(error instanceof RequestError && error.status === 503)
    return (
      <div className={styles.message} role="status">
        <h2 className={home.title}>
          {failed
            ? 'We couldn’t load this week’s summary.'
            : 'This week’s summary isn’t ready yet.'}
        </h2>
        <p className={home.body}>
          {failed ? 'Check your connection and try again.' : 'Try again later today.'}
        </p>
        <button type="button" className={home.ghost} onClick={() => mutate()}>
          Try again
        </button>
      </div>
    )
  }

  const period = [data.periodStart, data.periodEnd].map((iso) => formatDate(iso, DAY))

  return (
    <>
      <p className={styles.note}>
        {period.every(Boolean) && `${period.join(' to ')}. `}Written by AI, so check anything that
        matters.
      </p>
      <ul className={styles.list}>
        {data.sections.map((section) => (
          <Section key={section.kind} section={section} />
        ))}
      </ul>
    </>
  )
}
