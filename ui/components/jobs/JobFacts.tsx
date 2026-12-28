import {
  JobMetadataEnvelope,
  JobPostingDoc,
  commitmentTypeLabel,
  formatCompensation,
  formatDate,
  formatLocation,
  formatPostedAt,
  locationTypeLabel,
} from '@/lib/jobs/jobMetadata'
import styles from './JobPage.module.css'

export type JobFact = { label: string; value: string }

/**
 * The facts a candidate scans before reading a word of the posting. Built from
 * the IPFS document when present, falling back to the on-chain envelope so a
 * job saved before the richer form still shows what it knows.
 */
export function buildJobFacts({
  envelope,
  doc,
  deadline,
  postedAt,
  now,
}: {
  envelope: JobMetadataEnvelope
  doc?: JobPostingDoc | null
  deadline?: number
  postedAt?: number
  now?: number
}): JobFact[] {
  const commitment = [
    commitmentTypeLabel(doc?.commitment?.type || envelope.commitmentType),
    doc?.commitment?.duration,
  ].filter(Boolean)
  const hoursPerWeek = doc?.commitment?.hoursPerWeek ?? envelope.hoursPerWeek
  const closed = Boolean(deadline && now && deadline < now)

  const facts: [string, string | null | undefined][] = [
    ['Pay', formatCompensation(doc?.compensation) || envelope.compensation],
    ['Paid in', doc?.compensation?.paidIn],
    ['About the pay', doc?.compensation?.notes],
    ['Commitment', commitment.join(' · ') || (hoursPerWeek ? null : envelope.commitment)],
    ['Hours', hoursPerWeek ? `Up to ${hoursPerWeek} a week` : null],
    [
      'Location',
      formatLocation(doc?.location) ||
        envelope.location ||
        locationTypeLabel(envelope.locationType),
    ],
    ['Time zones', doc?.location?.timezones],
    ['Level', doc?.level || envelope.level],
    ['Starts', doc?.commitment?.startDate],
    [closed ? 'Applications closed' : 'Applications close', formatDate(deadline)],
    ['Posted', formatPostedAt(postedAt, now).replace(/^Posted /, '')],
  ]
  return facts.flatMap(([label, value]) => (value ? [{ label, value }] : []))
}

export default function JobFacts({ facts }: { facts: JobFact[] }) {
  if (!facts.length) return null

  return (
    <dl className={styles.facts}>
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt>{fact.label}</dt>
          {/* Dates follow the reader's time zone, which the server can't know. */}
          <dd suppressHydrationWarning>{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}
