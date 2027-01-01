import TeamABI from 'const/abis/Team.json'
import {
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
  TEAM_ADDRESSES,
  DISCORD_CITIZEN_ROLE_ID,
} from 'const/config'
import { useContext, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import sendDiscordMessage from '@/lib/discord/sendDiscordMessage'
import { applyHref } from '@/lib/jobs/applyLink'
import {
  JOB_CATEGORIES,
  JOB_COMMITMENT_TYPES,
  JOB_COMPENSATION_PERIODS,
  JOB_LOCATION_TYPES,
  JobCommitmentType,
  JobCompensationPeriod,
  JobLocationType,
  JobPostingDoc,
  MAX_SUMMARY_CHARS,
  buildJobMetadata,
  formatDate,
  isJobOpen,
  locationTypeLabel,
  normalizeJobPostingDoc,
  parseJobMetadata,
  serializeJobMetadata,
} from '@/lib/jobs/jobMetadata'
import { fetchJobPostingDoc, pinJobPostingDoc } from '@/lib/jobs/jobPostingDoc'
import { jobDiscordEmbed, jobOgFieldsFrom } from '@/lib/og/preview'
import { loadOwnerDisplayName } from '@/lib/project/loadOwnerDisplayName'
import { isProjectOwnerId, parseOwnerId } from '@/lib/project/projectOwnerId'
import { writeProjectTable } from '@/lib/project/projectTableWrite'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import { dateToUnix, firstDayAfterTomorrow, unixToDate } from '@/lib/subscription/dateField'
import cleanData from '@/lib/tableland/cleanData'
import { readTableRowId } from '@/lib/tableland/readTableRowId'
import { waitForReceipt } from '@/lib/tableland/waitForReceipt'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useCurrUnixTime from '@/lib/utils/hooks/useCurrUnixTime'
import { daysFromNowTimestamp } from '@/lib/utils/timestamp'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { Job } from '../jobs/Job'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { Field, More, goToField, pressOnSubmit } from './TeamForm'
import form from '../layout/Form.module.css'
import styles from './TeamForm.module.css'

type JobFormState = {
  title: string
  tag: string
  description: string
  contactInfo: string
  body: string
  commitmentType: string
  hoursPerWeek: string
  duration: string
  startDate: string
  locationType: string
  region: string
  timezones: string
  level: string
  compMin: string
  compMax: string
  compCurrency: string
  compPeriod: string
  compPaidIn: string
  compNotes: string
  /** Legacy / envelope display string; used when min/max are empty. */
  compDisplay: string
  skills: string
  responsibilities: string
  requirements: string
  niceToHave: string
  successCriteria: string
  whatWeOffer: string
  applicationRequirements: string
  hiringProcess: string
  links: string
}

const EMPTY_FORM: JobFormState = {
  title: '',
  tag: '',
  description: '',
  contactInfo: '',
  body: '',
  commitmentType: '',
  hoursPerWeek: '',
  duration: '',
  startDate: '',
  locationType: '',
  region: '',
  timezones: '',
  level: '',
  compMin: '',
  compMax: '',
  compCurrency: 'USD',
  compPeriod: 'month',
  compPaidIn: '',
  compNotes: '',
  compDisplay: '',
  skills: '',
  responsibilities: '',
  requirements: '',
  niceToHave: '',
  successCriteria: '',
  whatWeOffer: '',
  applicationRequirements: '',
  hiringProcess: '',
  links: '',
}

type TeamJobModalProps = {
  teamId: string
  setEnabled: (enabled: boolean) => void
  refreshJobs: Function
  jobTableContract: any
  edit?: boolean
  job?: Job
}

function toLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function fromLines(items?: string[]): string {
  return items?.length ? items.join('\n') : ''
}

function toNumber(value: string): number | undefined {
  const parsed = Number(value.replace(/,/g, ''))
  return value.trim() !== '' && Number.isFinite(parsed) ? parsed : undefined
}

/** `Label | detail` per line, so multi-part lists stay editable as plain text. */
function toPairs(value: string, keys: [string, string]) {
  return toLines(value).map((line) => {
    const [first, ...rest] = line.split('|')
    return { [keys[0]]: first.trim(), [keys[1]]: rest.join('|').trim() || undefined } as any
  })
}

function fromPairs(items: any[] | undefined, keys: [string, string]): string {
  if (!items?.length) return ''
  return items
    .map((item) => {
      const [first, second] = [item[keys[0]], item[keys[1]]]
      return second && second !== first ? `${first} | ${second}` : first
    })
    .join('\n')
}

/** A line can hold just the address, which then names itself. */
function toLinks(value: string) {
  return toPairs(value, ['label', 'url']).map((link) =>
    link.url ? link : { label: link.label, url: link.label }
  )
}

/** Inverse of `formatLocation`: region from an envelope card string. */
function regionFromEnvelope(location?: string, locationType?: JobLocationType): string {
  if (!location) return ''
  if (!locationType) return location
  const label = locationTypeLabel(locationType)
  if (!label) return location
  if (location === label) return ''
  const prefix = `${label} · `
  return location.startsWith(prefix) ? location.slice(prefix.length) : location
}

/** The categories, with the job's own one when it isn't on the list any more. */
function categories(current: string) {
  const known: readonly string[] = JOB_CATEGORIES
  return [...known, ...(current && !known.includes(current) ? [current] : [])].map((category) => ({
    value: category,
    label: category,
  }))
}

export default function TeamJobModal({
  teamId,
  setEnabled,
  refreshJobs,
  jobTableContract,
  edit,
  job,
}: TeamJobModalProps) {
  const account = useActiveAccount()
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingPosting, setIsLoadingPosting] = useState(false)
  const [postingLoadFailed, setPostingLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [checked, setChecked] = useState(false)

  const existingMetadata = parseJobMetadata(job?.metadata)

  const [fields, setFields] = useState<JobFormState>(
    edit
      ? {
          ...EMPTY_FORM,
          title: job?.title || '',
          tag: job?.tag || '',
          description: job?.description || '',
          // Put back when saving.
          contactInfo: (job?.contactInfo || '').replace(/^mailto:/i, ''),
          level: existingMetadata.level || '',
          commitmentType: existingMetadata.commitmentType || '',
          hoursPerWeek: existingMetadata.hoursPerWeek ? String(existingMetadata.hoursPerWeek) : '',
          locationType: existingMetadata.locationType || '',
          region: regionFromEnvelope(existingMetadata.location, existingMetadata.locationType),
          compDisplay: existingMetadata.compensation || '',
          skills: (existingMetadata.skills || []).join(', '),
        }
      : EMPTY_FORM
  )
  const [endTime, setEndTime] = useState(job?.endTime || 0)
  // Saved without its own date, a job closes when the listing ends. Leaving it blank here
  // keeps it that way when the listing is extended.
  const [applicationDeadline, setApplicationDeadline] = useState(
    existingMetadata.deadline === job?.endTime ? '' : unixToDate(existingMetadata.deadline)
  )

  const currTime = useCurrUnixTime()

  const teamContract = useContract({
    chain: selectedChain,
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
  })

  const update = (patch: Partial<JobFormState>) => setFields((prev) => ({ ...prev, ...patch }))

  // Rehydrate the long-form posting so an edit doesn't silently drop it.
  useEffect(() => {
    if (!edit || !existingMetadata.cid) return
    let cancelled = false
    setIsLoadingPosting(true)
    setPostingLoadFailed(false)
    fetchJobPostingDoc(existingMetadata.cid)
      .then((doc) => {
        if (cancelled) return
        if (!doc) {
          setPostingLoadFailed(true)
          return
        }
        setFields((prev) => ({
          ...prev,
          body: doc.body || prev.body,
          responsibilities: fromLines(doc.responsibilities) || prev.responsibilities,
          requirements: fromLines(doc.requirements) || prev.requirements,
          niceToHave: fromLines(doc.niceToHave) || prev.niceToHave,
          successCriteria: fromLines(doc.successCriteria) || prev.successCriteria,
          whatWeOffer: fromLines(doc.whatWeOffer) || prev.whatWeOffer,
          applicationRequirements:
            fromLines(doc.applicationRequirements) || prev.applicationRequirements,
          hiringProcess: fromPairs(doc.hiringProcess, ['label', 'detail']) || prev.hiringProcess,
          links: fromPairs(doc.links, ['label', 'url']) || prev.links,
          skills: doc.skills?.join(', ') || prev.skills,
          level: doc.level || prev.level,
          commitmentType: doc.commitment?.type || prev.commitmentType,
          hoursPerWeek: doc.commitment?.hoursPerWeek
            ? String(doc.commitment.hoursPerWeek)
            : prev.hoursPerWeek,
          duration: doc.commitment?.duration || prev.duration,
          startDate: doc.commitment?.startDate || prev.startDate,
          locationType: doc.location?.type || prev.locationType,
          region: doc.location?.region || prev.region,
          timezones: doc.location?.timezones || prev.timezones,
          compMin: doc.compensation?.min != null ? String(doc.compensation.min) : prev.compMin,
          compMax: doc.compensation?.max != null ? String(doc.compensation.max) : prev.compMax,
          compCurrency: doc.compensation?.currency || prev.compCurrency,
          compPeriod: doc.compensation?.period || prev.compPeriod,
          compPaidIn: doc.compensation?.paidIn || prev.compPaidIn,
          compNotes: doc.compensation?.notes || prev.compNotes,
          // The card's text is made from the amounts, so with amounts it isn't the author's own.
          compDisplay:
            doc.compensation?.display ||
            (doc.compensation?.min != null || doc.compensation?.max != null
              ? ''
              : prev.compDisplay),
        }))
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPosting(false)
      })
    return () => {
      cancelled = true
    }
  }, [edit, existingMetadata.cid, loadAttempt])

  // In the order they appear, so the first one is where to go.
  const number = (value: string) => value.trim() !== '' && toNumber(value) === undefined
  const contact = fields.contactInfo.trim()
  const problems: [string, string | false][] = [
    ['job-title-input', !fields.title.trim() && 'Add a title.'],
    ['job-description-input', !fields.description.trim() && 'Add a short summary.'],
    [
      'job-application-link-input',
      !contact
        ? 'Add a link or an email address.'
        : // Anything with an @ is saved as an email.
          contact.includes('@') &&
          !applyHref(contact).startsWith('mailto:') &&
          "This isn't an email address, and links with an @ in them don't work here. Use another link.",
    ],
    [
      'job-end-time-input',
      (endTime === 0 || endTime < daysFromNowTimestamp(1)) &&
        'Choose a date at least a full day from now.',
    ],
    ['job-hours-input', number(fields.hoursPerWeek) && 'Enter one number, like 10.'],
    ['job-comp-min-input', number(fields.compMin) && 'Enter a number, like 3000.'],
    ['job-comp-max-input', number(fields.compMax) && 'Enter a number, like 4500.'],
  ]
  const errorFor = (id: string) =>
    (checked && problems.find(([field]) => field === id)?.[1]) || undefined

  function buildPostingDoc(expiry: number): JobPostingDoc | null {
    const deadline = dateToUnix(applicationDeadline) ?? (expiry > 0 ? expiry : undefined)

    return normalizeJobPostingDoc({
      body: fields.body,
      responsibilities: toLines(fields.responsibilities),
      requirements: toLines(fields.requirements),
      niceToHave: toLines(fields.niceToHave),
      successCriteria: toLines(fields.successCriteria),
      whatWeOffer: toLines(fields.whatWeOffer),
      applicationRequirements: toLines(fields.applicationRequirements),
      hiringProcess: toPairs(fields.hiringProcess, ['label', 'detail']),
      links: toLinks(fields.links),
      skills: fields.skills
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
      level: fields.level,
      commitment: {
        type: (fields.commitmentType || undefined) as JobCommitmentType | undefined,
        hoursPerWeek: toNumber(fields.hoursPerWeek),
        duration: fields.duration,
        startDate: fields.startDate,
      },
      location: {
        type: (fields.locationType || undefined) as JobLocationType | undefined,
        region: fields.region,
        timezones: fields.timezones,
      },
      compensation: {
        min: toNumber(fields.compMin),
        max: toNumber(fields.compMax),
        currency: fields.compCurrency,
        period: (fields.compPeriod || undefined) as JobCompensationPeriod | undefined,
        paidIn: fields.compPaidIn,
        notes: fields.compNotes,
        display:
          toNumber(fields.compMin) === undefined && toNumber(fields.compMax) === undefined
            ? fields.compDisplay
            : undefined,
      },
      applicationDeadline: deadline,
    })
  }

  async function buildMetadataColumn(expiry: number): Promise<string> {
    const doc = buildPostingDoc(expiry)
    if (!doc) return ''

    let cid: string | undefined
    try {
      cid = await pinJobPostingDoc(doc, fields.title)
    } catch (error) {
      console.error('Failed to pin job posting document:', error)
      // On edit the metadata column already points at a stored document. Writing
      // without that CID orphans the live posting; abort so the author can retry.
      if (edit) {
        throw new Error("The full description didn't save, so nothing was changed. Try again.")
      }
      toast.error(
        "The full description didn't save. The job is posted with its summary and key details only."
      )
    }

    return serializeJobMetadata(buildJobMetadata(doc, cid))
  }

  async function announce(jobId: string | undefined, jobTeamId: string) {
    try {
      const teamName = await loadOwnerDisplayName(selectedChain, jobTeamId)
      const link = jobId ? `${DEPLOYED_ORIGIN}/jobs/${jobId}` : `${DEPLOYED_ORIGIN}/jobs`
      const doc = buildPostingDoc(0)
      const preview = jobOgFieldsFrom({
        job: { title: fields.title, tag: fields.tag },
        envelope: doc ? buildJobMetadata(doc) : undefined,
        doc,
        teamName,
      })
      sendDiscordMessage(
        'networkNotifications',
        `## [**${teamName}** has ${
          edit ? 'updated a' : 'posted a new'
        } job](${link}) <@&${DISCORD_CITIZEN_ROLE_ID}>`,
        [jobDiscordEmbed({ fields: preview, summary: fields.description, url: link, teamName })]
      )
    } catch (error) {
      console.error('Failed to send job Discord notification:', error)
    }
  }

  /**
   * The transaction confirming doesn't mean the job was saved: Tableland can
   * still reject the row. Announce and close only once it has been accepted.
   */
  async function finishSave(chainId: number, transactionHash: string, jobId: string | undefined) {
    const result = await waitForReceipt({ chainId, transactionHash })

    if (result.status === 'rejected') {
      console.error('Tableland rejected the job:', result.error)
      throw new Error(
        `The transaction went through, but the job wasn't saved. Your details are still here, so you can try again. (${result.error})`
      )
    }

    if (result.status === 'saved') {
      await announce(jobId, teamId)
    } else {
      toast(
        'The transaction went through, but the job is taking longer than usual to save. Check the jobs board in a few minutes before you post it again.',
        { duration: 15000 }
      )
    }

    refreshJobs()
    setIsLoading(false)
    setEnabled(false)
  }

  async function save() {
    setChecked(true)
    const problem = problems.find(([, text]) => text)
    if (problem) {
      goToField(problem[0])
      return
    }

    // Saving before the stored posting is in the form would replace the
    // long-form description with whatever the fields happen to hold.
    if (isLoadingPosting) {
      return toast.error('The saved description is still loading. Try again in a moment.')
    }
    if (postingLoadFailed) {
      return toast.error("The saved description didn't load, so saving now would erase it.")
    }

    if (!account) return toast.error('Connect your wallet first.')

    setIsLoading(true)

    try {
      const metadata = await buildMetadataColumn(endTime)
      const cleanedData = cleanData({
        title: fields.title,
        description: fields.description,
        contactInfo: fields.contactInfo,
        tag: fields.tag,
        metadata,
      })

      //Check if the contact info is an email and append mailto: if needed
      const formattedContactInfo =
        cleanedData.contactInfo.includes('@') && !cleanedData.contactInfo.startsWith('mailto:')
          ? `mailto:${cleanedData.contactInfo}`
          : cleanedData.contactInfo

      const writtenAt = currTime

      if (isProjectOwnerId(teamId)) {
        const { rowId, transactionHash } = await writeProjectTable({
          table: 'jobs',
          action: edit ? 'update' : 'insert',
          projectId: parseOwnerId(teamId).id,
          rowId: edit ? job?.id : undefined,
          fields: {
            title: cleanedData.title,
            description: cleanedData.description,
            tag: cleanedData.tag,
            metadata: cleanedData.metadata,
            endTime,
            timestamp: writtenAt,
            contactInfo: formattedContactInfo,
          },
        })
        // The relay always writes on the app's default chain.
        await finishSave(DEFAULT_CHAIN_V5.id, transactionHash, rowId)
        return
      }

      const transaction = edit
        ? prepareContractCall({
            contract: jobTableContract,
            method: 'updateTable' as string,
            params: [
              job?.id,
              cleanedData.title,
              cleanedData.description,
              teamId,
              cleanedData.tag,
              cleanedData.metadata,
              endTime,
              writtenAt,
              formattedContactInfo,
            ],
          })
        : prepareContractCall({
            contract: jobTableContract,
            method: 'insertIntoTable' as string,
            params: [
              cleanedData.title,
              cleanedData.description,
              teamId,
              cleanedData.tag,
              cleanedData.metadata,
              endTime,
              writtenAt,
              formattedContactInfo,
            ],
          })

      const receipt: any = await sendAndConfirmTransaction({ transaction, account })

      const jobId = edit ? String(job?.id) : readTableRowId(receipt, jobTableContract?.address)
      await finishSave(jobTableContract.chain.id, receipt.transactionHash, jobId)
    } catch (err: any) {
      console.log(err)
      toast.error(safeErrorText(err) ?? (err?.message || "The job wasn't saved. Try again."), {
        duration: 15000,
      })
      setIsLoading(false)
    }
  }

  const text = (id: string, key: keyof JobFormState) => ({
    id,
    value: fields[key],
    error: errorFor(id),
    onChange: (value: string) => update({ [key]: value }),
  })

  return (
    <SiteDialog
      id="team-job-modal-backdrop"
      title={edit ? 'Edit job' : 'Add a job'}
      onClose={() => setEnabled(false)}
      wide
      footer={
        <>
          <PrivyWeb3Button
            id="team-job-save"
            requiredChain={DEFAULT_CHAIN_V5}
            label={edit ? 'Save changes' : 'Post job'}
            isDisabled={
              !teamContract ||
              !jobTableContract ||
              isLoading ||
              isLoadingPosting ||
              postingLoadFailed
            }
            action={save}
            className={styles.full}
            loadingLabel="Saving…"
          />
          {isLoading && (
            <p className={styles.saving} role="status">
              Saving can take up to 90 seconds. Keep this window open to see whether it worked.
            </p>
          )}
        </>
      }
    >
      <form className={form.form} onSubmit={pressOnSubmit('team-job-save')} noValidate>
        {job?.endTime ? (
          <p id="job-expiration-status">
            {isJobOpen({ endTime: job.endTime }, currTime)
              ? `This listing ends on ${formatDate(job.endTime)}.`
              : `This listing ended on ${formatDate(
                  job.endTime
                )}. Set a new end date to post it again.`}
          </p>
        ) : null}

        {isLoadingPosting && <p role="status">Loading the saved description…</p>}

        {postingLoadFailed && (
          <div id="job-posting-load-error" className={form.notice} data-tone="bad" role="alert">
            <p>The saved description didn&rsquo;t load. Saving now would erase it.</p>
            <button
              type="button"
              className={form.quiet}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Load it again
            </button>
          </div>
        )}

        <Field {...text('job-title-input', 'title')} label="Title" maxLength={100} />

        <Field
          {...text('job-category-input', 'tag')}
          label="Category"
          note="(optional)"
          options={categories(fields.tag)}
          placeholder="Not specified"
        />

        <Field
          {...text('job-description-input', 'description')}
          label="Short summary"
          hint={`Up to ${MAX_SUMMARY_CHARS} characters. It shows on the jobs board, when the link is shared and in the Discord announcement.`}
          rows={3}
          maxLength={MAX_SUMMARY_CHARS}
        />

        <Field
          {...text('job-body-input', 'body')}
          label="Full description"
          note="(optional)"
          hint="You can use Markdown for headings, lists, links and tables. Pay, hours and location have their own fields below."
          placeholder="What this person owns, and why the role exists"
          rows={10}
        />

        <Field
          {...text('job-application-link-input', 'contactInfo')}
          label="Where to apply"
          hint="A link or an email address. Only Citizens see it."
          placeholder="https://… or name@example.com"
          maxLength={500}
        />

        <div className={form.pair}>
          <Field
            id="job-end-time-input"
            label="Listing ends"
            type="date"
            min={firstDayAfterTomorrow()}
            value={unixToDate(endTime)}
            onChange={(value) => setEndTime(dateToUnix(value) || 0)}
            error={errorFor('job-end-time-input')}
          />
          <Field
            id="job-application-deadline-input"
            label="Applications close"
            note="(optional)"
            type="date"
            value={applicationDeadline}
            onChange={setApplicationDeadline}
            hint="The same day the listing ends, unless you choose another."
          />
        </div>

        <div>
          <More
            title="Pay, hours and location"
            text="Candidates see these first, and can filter the jobs board by them. All optional."
          >
            <div className={form.pair}>
              <Field
                {...text('job-commitment-input', 'commitmentType')}
                label="Commitment"
                options={JOB_COMMITMENT_TYPES}
                placeholder="Not specified"
              />
              <Field
                {...text('job-hours-input', 'hoursPerWeek')}
                label="Hours per week"
                inputMode="numeric"
                placeholder="10"
              />
              <Field
                {...text('job-duration-input', 'duration')}
                label="How long"
                placeholder="Ongoing, 6 months"
              />
              <Field
                {...text('job-start-date-input', 'startDate')}
                label="Start date"
                placeholder="As soon as possible"
              />
              <Field
                {...text('job-location-type-input', 'locationType')}
                label="Where the work happens"
                options={JOB_LOCATION_TYPES}
                placeholder="Not specified"
              />
              <Field
                {...text('job-region-input', 'region')}
                label="Region"
                placeholder="Worldwide, Berlin"
              />
              <Field
                {...text('job-timezones-input', 'timezones')}
                label="Time zones"
                placeholder="Overlaps with US and EU hours"
              />
              <Field
                {...text('job-level-input', 'level')}
                label="Level"
                placeholder="Junior, mid, senior"
              />
              <Field
                {...text('job-comp-min-input', 'compMin')}
                label="Pay from"
                note={`(${fields.compCurrency})`}
                inputMode="decimal"
                placeholder="3000"
              />
              <Field
                {...text('job-comp-max-input', 'compMax')}
                label="Pay to"
                note={`(${fields.compCurrency})`}
                inputMode="decimal"
                placeholder="4500"
              />
              <Field
                {...text('job-comp-period-input', 'compPeriod')}
                label="Paid"
                options={JOB_COMPENSATION_PERIODS}
                placeholder="Not specified"
              />
              <Field
                {...text('job-comp-paid-in-input', 'compPaidIn')}
                label="Paid in"
                placeholder="Dollars, MOONEY or both"
              />
            </div>
            <Field
              {...text('job-comp-display-input', 'compDisplay')}
              label="Pay in words"
              hint="Shown only when the amounts above are empty. Clear it to show no pay."
              placeholder="Bounty, negotiable"
            />
            <Field
              {...text('job-comp-notes-input', 'compNotes')}
              label="More about pay"
              hint="How the amount is decided, and when it is reviewed."
              rows={3}
            />
            <Field
              {...text('job-skills-input', 'skills')}
              label="Skills"
              hint="Separate them with commas. People can search the jobs board by them."
              placeholder="Short-form video, analytics"
            />
          </More>

          <More
            title="More about the role"
            text="Short lists candidates can check themselves against. All optional."
          >
            <Field
              {...text('job-responsibilities-input', 'responsibilities')}
              label="What they'll own"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-requirements-input', 'requirements')}
              label="Requirements"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-nice-to-have-input', 'niceToHave')}
              label="Nice to have"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-success-input', 'successCriteria')}
              label="What success looks like"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-offer-input', 'whatWeOffer')}
              label="What you offer"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-application-requirements-input', 'applicationRequirements')}
              label="What to include in an application"
              hint="One per line."
              rows={4}
            />
            <Field
              {...text('job-hiring-process-input', 'hiringProcess')}
              label="Hiring process"
              hint="One step per line, with what happens after a | sign."
              placeholder={'Interview | 30 minutes with the team\nPaid trial | One small project'}
              rows={4}
            />
            <Field
              {...text('job-links-input', 'links')}
              label="Worth reading before applying"
              hint="One link per line, with its name before a | sign."
              placeholder="Treasury | https://moondao.com/treasury"
              rows={4}
            />
          </More>
        </div>
        <button type="submit" hidden />
      </form>
    </SiteDialog>
  )
}
