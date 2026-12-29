import { trimActionsFromBody } from '@nance/nance-sdk'
import { formatDistanceToNowStrict, fromUnixTime, getUnixTime } from 'date-fns'
import { useRouter } from 'next/router'
import { type FormEvent, useContext, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { useLocalStorage } from 'react-use'
import remarkGfm from 'remark-gfm'
import { useActiveAccount } from 'thirdweb/react'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { Project } from '@/lib/project/useProjectData'
import type { ProposalAIReviewResult } from '@/lib/proposals/aiReview'
import { extractUsdBudget } from '@/lib/proposals/extractUsdBudget'
import GoogleDocsImport from './GoogleDocsImport'
import ProposalAIReview from './ProposalAIReview'
import ProposalSubmissionCTA from './ProposalSubmissionCTA'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProposalForm.module.css'

export type ProposalCache = {
  title?: string
  body?: string
  timestamp: number
}

/** Parts of a saved proposal that this form doesn't show but has to keep. */
type SavedProposal = { budget?: unknown; nonProjectProposal?: boolean }

type ProposalEditorProps = {
  /** Set when an author comes back to change their proposal. */
  project?: Project
  /** The most one project can get this round, in dollars. Unset when it isn't decided yet. */
  maxAskUsd?: number
}

type Problems = { body?: string; title?: string; email?: string; send?: string }

// The server skips a new title longer than this when a proposal changes.
const MAX_EDITED_TITLE = 100

const dollars = (amount: number) =>
  `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

// Headings inside someone's proposal sit below the page's own.
const PREVIEW_HEADINGS = { h1: 'h4', h2: 'h4', h3: 'h5' } as const

export default function ProposalEditor({ project, maxAskUsd }: ProposalEditorProps) {
  const router = useRouter()
  const address = useActiveAccount()?.address
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { login, authenticated } = usePrivyAccount()

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [email, setEmail] = useState('')
  const [isGovernance, setIsGovernance] = useState(false)
  const [saved, setSaved] = useState<SavedProposal>()
  const [loadFailed, setLoadFailed] = useState(false)

  const [importing, setImporting] = useState(false)
  const [sending, setSending] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [aiReview, setAIReview] = useState<ProposalAIReviewResult>()
  const [sentId, setSentId] = useState<number | string>()

  const importBox = useRef<HTMLDivElement>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const emailField = useRef<HTMLInputElement>(null)

  const isEditing = !!project
  const loadingSaved = isEditing && !saved && !loadFailed

  useEffect(() => {
    if (!project) return
    if (!project.proposalIPFS) return setLoadFailed(true)
    let cancelled = false
    async function load(url: string) {
      try {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const proposal = await response.json()
        if (cancelled) return
        const [heading, ...rest] = proposal.body.split('\n')
        setTitle(heading.replace(/^#+/, '').trim())
        setBody(rest.join('\n').trim())
        setIsGovernance(!!proposal.nonProjectProposal)
        setSaved(proposal)
      } catch (error) {
        console.error('Could not load the proposal to edit:', error)
        if (!cancelled) setLoadFailed(true)
      }
    }
    load(project.proposalIPFS)
    return () => {
      cancelled = true
    }
  }, [project])

  // A draft stays on this device until it is sent. `found` is one from an earlier visit.
  const [draft, saveDraft, clearDraft] = useLocalStorage<ProposalCache>(
    `NanceProposalCacheV1-${project?.id || 'new'}`
  )
  const [found, setFound] = useState<ProposalCache>()
  const changed = useRef(false)

  useEffect(() => {
    if (draft?.title || draft?.body) setFound(draft)
    // Only what was there when the page opened.
  }, [])

  useEffect(() => {
    if (!changed.current) return
    saveDraft({
      title: title || found?.title,
      body: body || found?.body,
      timestamp: getUnixTime(new Date()),
    })
    // `found` only fills gaps, so a change to it isn't a change to the draft.
  }, [title, body])

  function changeTitle(value: string) {
    changed.current = true
    setTitle(value)
    setProblems((shown) => ({ ...shown, title: undefined }))
  }

  function changeBody(value: string) {
    changed.current = true
    setBody(value)
    setFound(undefined)
    setProblems((shown) => ({ ...shown, body: undefined }))
  }

  function continueDraft() {
    if (!found) return
    changeTitle(found.title || title)
    changeBody(trimActionsFromBody(found.body || body))
  }

  function deleteDraft() {
    clearDraft()
    setFound(undefined)
  }

  const askUsd = body ? extractUsdBudget({ body, budget: saved?.budget }) : 0

  function checkFields(): Problems {
    const name = title.trim()
    return {
      body: body.trim() ? undefined : 'Import your document first.',
      title: !name
        ? 'Add a title.'
        : name.toLowerCase() === 'untitled'
        ? 'Give your proposal a title that says what it is about.'
        : isEditing && name.length > MAX_EDITED_TITLE
        ? `Keep the title under ${MAX_EDITED_TITLE} characters. It has ${name.length}.`
        : undefined,
      email:
        !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? undefined
          : 'Check your email address. It should look like name@example.com.',
    }
  }

  async function announce(proposalId: number | string, proposalTitle: string) {
    try {
      const { getAccessToken } = await import('@privy-io/react-auth')
      const accessToken = await getAccessToken()
      await fetch('/api/proposal/new-proposal-notification', {
        method: 'POST',
        body: JSON.stringify({ proposalId, proposalTitle, accessToken, selectedWallet }),
      })
    } catch (error) {
      console.error('Failed to send notification:', error)
    }
    if (!email) return
    try {
      const response = await fetch('/api/proposals/send-confirmation-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, proposalId, proposalTitle }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
    } catch (error) {
      console.error('Failed to send confirmation email:', error)
    }
  }

  async function submitProposal(event: FormEvent) {
    event.preventDefault()
    if (sending || importing) return

    const wrong = checkFields()
    setProblems(wrong)
    if (wrong.body) return importBox.current?.querySelector('input')?.focus()
    if (wrong.title) return titleField.current?.focus()
    if (wrong.email) return emailField.current?.focus()
    if (!address) {
      return setProblems({ send: 'No wallet is connected. Connect one, then try again.' })
    }

    setSending(true)
    const name = title.trim()
    let proposalIPFS: string
    try {
      const contents = JSON.stringify({
        body: `# ${name}\n\n${body}`,
        budget: saved?.budget,
        authorAddress: address,
        nonProjectProposal: isGovernance,
      })
      const file = new File([contents], `${name.replace(/\s+/g, '-')}.md`, {
        type: 'application/json',
      })
      proposalIPFS = (await pinBlobOrFile(file, '/api/ipfs/pin')).url
      if (!proposalIPFS) throw new Error('Empty IPFS URL returned')
    } catch (error) {
      console.error('Failed to pin proposal to IPFS:', error)
      setProblems({ send: "Your proposal didn't upload. Check your connection and try again." })
      setSending(false)
      return
    }

    let response: Response | undefined
    let result: { proposalId?: number | string; error?: string } | undefined
    try {
      response = await fetch('/api/proposals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          proposalTitle: name,
          proposalIPFS,
          proposalId: project?.MDP || 0,
          body,
        }),
      })
      result = await response.json()
    } catch (error) {
      console.error('Submitting the proposal gave no answer:', error)
    }

    if (!response?.ok || !result) {
      // Without an answer it may still have gone through, and sending again would make a second one.
      setProblems({
        send:
          result?.error ||
          'We lost the connection before we got an answer. Look for your proposal on the projects page before you send it again.',
      })
      setSending(false)
      return
    }

    changed.current = false
    clearDraft()
    const id = result.proposalId ?? project?.MDP
    if (isEditing) {
      await router.push(`/project/${id}?updated=1`)
      return
    }
    setSending(false)
    setSentId(id)
    if (id !== undefined) announce(id, name)
  }

  return (
    <>
      <form onSubmit={submitProposal} noValidate className={styles.form}>
        <fieldset disabled={sending || loadingSaved}>
          {loadingSaved && <p role="status">Loading your proposal…</p>}
          {loadFailed && (
            <p role="alert" className={styles.error}>
              Your saved proposal didn&apos;t load. Reload the page before you change anything.
            </p>
          )}

          {found && (
            <div className={styles.draft}>
              <p>
                You have a draft on this device
                {found.title && <>: &ldquo;{found.title}&rdquo;</>}
                {found.timestamp > 0 && (
                  <>
                    , saved{' '}
                    {formatDistanceToNowStrict(fromUnixTime(found.timestamp), { addSuffix: true })}
                  </>
                )}
                .
              </p>
              <button type="button" className={styles.quiet} onClick={continueDraft}>
                Continue with it
              </button>
              <button type="button" className={styles.quiet} onClick={deleteDraft}>
                Delete it
              </button>
            </div>
          )}

          <div ref={importBox}>
            <GoogleDocsImport
              setMarkdown={changeBody}
              setTitle={changeTitle}
              onImportStart={() => setImporting(true)}
              onImportEnd={() => setImporting(false)}
            />
            {problems.body && (
              <p role="alert" className={styles.error}>
                {problems.body}
              </p>
            )}
          </div>

          <div>
            <label className={styles.label} htmlFor="proposal-title">
              Title
            </label>
            <input
              id="proposal-title"
              ref={titleField}
              type="text"
              className={styles.field}
              value={title}
              onChange={(e) => changeTitle(e.target.value)}
              autoComplete="off"
              aria-invalid={!!problems.title}
              aria-describedby={problems.title ? 'proposal-title-problem' : undefined}
            />
            {problems.title && (
              <p id="proposal-title-problem" role="alert" className={styles.error}>
                {problems.title}
              </p>
            )}
          </div>

          {body && (
            <>
              <div>
                <p id="proposal-preview" className={styles.label}>
                  How it will look
                </p>
                <div
                  role="region"
                  aria-labelledby="proposal-preview"
                  tabIndex={0}
                  className={styles.preview}
                >
                  <div className="prose prose-invert max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={PREVIEW_HEADINGS}>
                      {body}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
              {!isGovernance && (
                <div className={styles.ask}>
                  <dl>
                    <dt>What you&apos;re asking for</dt>
                    <dd>{askUsd > 0 ? dollars(askUsd) : 'Not found'}</dd>
                  </dl>
                  <p className={askUsd > 0 ? styles.hint : styles.error}>
                    {askUsd > 0
                      ? 'We read this from your document, and voters see it. If it’s wrong, fix the Total row in your budget table and import the document again.'
                      : 'We couldn’t find a total in your document, so voters would see $0. Add a Total row with a dollar amount to your budget table, and import the document again.'}
                  </p>
                  {maxAskUsd !== undefined && askUsd > maxAskUsd && (
                    <p className={styles.error}>
                      The most one project can get this round is {dollars(maxAskUsd)}. If yours
                      wins, that&apos;s what it gets.
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          <label className={styles.agree}>
            <input
              type="checkbox"
              checked={isGovernance}
              onChange={(e) => setIsGovernance(e.target.checked)}
            />
            <span>
              <strong>This isn&apos;t a project</strong>
              <span>
                Tick this for a change to how MoonDAO works. It&apos;s listed with the governance
                proposals instead of the projects.
              </span>
            </span>
          </label>

          {!isEditing && (
            <div>
              <label className={styles.label} htmlFor="proposal-email">
                Email <span>(optional)</span>
              </label>
              <input
                id="proposal-email"
                ref={emailField}
                type="email"
                className={styles.field}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value.trim())
                  setProblems((shown) => ({ ...shown, email: undefined }))
                }}
                autoComplete="email"
                placeholder="name@example.com"
                aria-invalid={!!problems.email}
                aria-describedby={
                  problems.email
                    ? 'proposal-email-hint proposal-email-problem'
                    : 'proposal-email-hint'
                }
              />
              <p id="proposal-email-hint" className={styles.hint}>
                We&apos;ll send you a link to your proposal and what to do next.
              </p>
              {problems.email && (
                <p id="proposal-email-problem" role="alert" className={styles.error}>
                  {problems.email}
                </p>
              )}
            </div>
          )}

          <ProposalAIReview
            title={title}
            body={body}
            budgetHintUsd={askUsd > 0 ? askUsd : undefined}
            onReview={setAIReview}
          />

          <div className={styles.send}>
            {authenticated ? (
              <button type="submit" className={home.button} disabled={importing || loadFailed}>
                {sending ? 'Sending…' : isEditing ? 'Save changes' : 'Send my proposal'}
              </button>
            ) : (
              <button type="button" className={home.button} onClick={() => login()}>
                {isEditing ? 'Sign in to save changes' : 'Sign in to send it'}
              </button>
            )}
            <p role="status">
              {sending
                ? 'This can take a minute. Keep this page open.'
                : authenticated && !address
                ? 'No wallet is connected. Connect one to send your proposal.'
                : address
                ? isEditing
                  ? `You're signed in as ${address}. Only the wallet that sent this proposal can change it.`
                  : `It will be sent as ${address}. Only this wallet can change it later.`
                : ''}
            </p>
            {problems.send && (
              <p role="alert" className={styles.error}>
                {problems.send}
              </p>
            )}
          </div>
        </fieldset>
      </form>

      {sentId !== undefined && (
        <ProposalSubmissionCTA
          aiReview={aiReview}
          onClose={() => router.push(`/project/${sentId}?new=1`)}
        />
      )}
    </>
  )
}
