import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useRouter } from 'next/router'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { ProposalStatus } from '@/lib/nance/useProposalStatus'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import GoogleDocsImport from './GoogleDocsImport'
import MarkdownWithTOC from './MarkdownWithTOC'
import styles from './ProposalActions.module.css'

interface ProposalEditSectionProps {
  proposalJSON: any
  projectName: string
  mdp: number
  // Lifecycle gate. Editing a proposal post-approval would let the
  // author rewrite the text members already voted on, so we lock it
  // once `proposalStatus === 'Approved'`. Optional so legacy callers
  // (and tests) keep working without a status feed.
  proposalStatus?: ProposalStatus
}

export default function ProposalEditSection({
  proposalJSON,
  projectName,
  mdp,
  proposalStatus,
}: ProposalEditSectionProps) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address
  const { authenticated } = usePrivyAccount()

  const [isEditing, setIsEditing] = useState(false)
  const [newBody, setNewBody] = useState<string | undefined>()
  const [newTitle, setNewTitle] = useState<string | undefined>()
  const [isImporting, setIsImporting] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  const isAuthor =
    authenticated &&
    address &&
    proposalJSON?.authorAddress &&
    address.toLowerCase() === proposalJSON.authorAddress.toLowerCase()

  if (!isAuthor) return null
  if (proposalStatus === 'Approved') return null

  const handleSetMarkdown = (markdown: string) => {
    setNewBody(markdown)
  }

  const handleUpdate = async () => {
    const title = (newTitle ?? projectName).trim()
    if (!title || title.toLowerCase() === 'untitled') {
      toast.error('Please enter a meaningful proposal title.', {
        style: toastStyle,
      })
      return
    }

    const hasNewBody = !!newBody
    const hasNewTitle = newTitle !== undefined && newTitle.trim() !== projectName.trim()
    if (!hasNewBody && !hasNewTitle) {
      toast.error('Please change the title or import an updated Google Doc.', {
        style: toastStyle,
      })
      return
    }

    setIsUpdating(true)
    try {
      let proposalIPFS: string | undefined

      if (hasNewBody) {
        const header = `# ${title}\n\n`
        const fileName = `${title.replace(/\s+/g, '-')}.md`

        const fileContents = JSON.stringify({
          body: header + newBody,
          budget: proposalJSON?.budget,
          authorAddress: address,
          nonProjectProposal: proposalJSON?.nonProjectProposal,
        })

        const file = new File([fileContents], fileName, {
          type: 'application/json',
        })
        const pinResult = await pinBlobOrFile(file, '/api/ipfs/pin')
        proposalIPFS = pinResult.url
      }

      const res = await fetch('/api/proposals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          ...(hasNewTitle ? { proposalTitle: title } : {}),
          ...(proposalIPFS ? { proposalIPFS } : {}),
          proposalId: mdp,
        }),
      })

      if (!res.ok) {
        const { error } = await res.json()
        throw new Error(error || 'Failed to update proposal')
      }

      toast.success('Proposal updated successfully! Refreshing...', {
        style: toastStyle,
      })
      setTimeout(() => {
        router.replace(`/project/${mdp}?updated=1`)
      }, 2000)
    } catch (error: any) {
      console.error('Error updating proposal:', error)
      toast.error(error.message || 'Failed to update proposal', {
        style: toastStyle,
      })
    } finally {
      setIsUpdating(false)
    }
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      // Deleting reuses the edit flow: re-pin the proposal content with a
      // `deleted` flag, then point the on-chain row at it. Every frontend
      // surface that reads the proposal JSON filters `deleted` out, so it
      // disappears from the UI for everyone.
      const fileContents = JSON.stringify({
        ...proposalJSON,
        authorAddress: proposalJSON?.authorAddress ?? address,
        deleted: true,
      })
      const file = new File([fileContents], `${projectName || 'proposal'}.md`, {
        type: 'application/json',
      })
      const pinResult = await pinBlobOrFile(file, '/api/ipfs/pin')

      const res = await fetch('/api/proposals/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address,
          proposalIPFS: pinResult.url,
          proposalId: mdp,
        }),
      })

      if (!res.ok) {
        const { error } = await res.json()
        throw new Error(error || 'Failed to delete proposal')
      }

      toast.success('Proposal deleted. Redirecting...', { style: toastStyle })
      setTimeout(() => {
        router.replace('/projects')
      }, 2000)
    } catch (error: any) {
      console.error('Error deleting proposal:', error)
      toast.error(error.message || 'Failed to delete proposal', {
        style: toastStyle,
      })
      setIsDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  if (!isEditing) {
    return (
      <>
        <button
          type="button"
          data-testid="edit-proposal-button"
          onClick={() => setIsEditing(true)}
          className={styles.quiet}
        >
          Edit proposal
        </button>
        <button
          type="button"
          data-testid="delete-proposal-button"
          onClick={() => setShowDeleteConfirm(true)}
          className={styles.quiet}
        >
          Delete proposal
        </button>
        <Dialog
          open={showDeleteConfirm}
          onClose={() => !isDeleting && setShowDeleteConfirm(false)}
          className={styles.layer}
        >
          <div className={styles.shade} aria-hidden />
          <div className={styles.scroll}>
            <DialogPanel
              data-testid="delete-proposal-modal"
              className={`${home.root} ${styles.panel}`}
            >
              <DialogTitle className={home.title}>Delete this proposal?</DialogTitle>
              <p className={styles.name}>
                MDP-{mdp}: {projectName} is taken off every list. You can&apos;t undo this.
              </p>
              <div className={styles.pair}>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className={home.ghost}
                >
                  Keep it
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-proposal-button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className={home.button}
                >
                  {isDeleting ? 'Deleting…' : 'Delete it'}
                </button>
              </div>
            </DialogPanel>
          </div>
        </Dialog>
      </>
    )
  }

  return (
    <section
      data-testid="edit-proposal-panel"
      aria-labelledby="edit-proposal"
      className={styles.edit}
    >
      <div className={styles.editHead}>
        <h2 id="edit-proposal" className={home.title}>
          Edit your proposal
        </h2>
        <button
          type="button"
          onClick={() => {
            setIsEditing(false)
            setNewBody(undefined)
            setNewTitle(undefined)
          }}
        >
          <span className="sr-only">Stop editing</span>
          <XMarkIcon aria-hidden />
        </button>
      </div>
      <p>Change the title, or import the document again to replace the text.</p>

      <label className={styles.field}>
        <span>Title</span>
        <input
          id="proposal-title"
          type="text"
          value={newTitle ?? projectName}
          onChange={(e) => setNewTitle(e.target.value)}
        />
      </label>

      <div className={isImporting ? styles.busy : undefined}>
        <GoogleDocsImport
          setMarkdown={handleSetMarkdown}
          setTitle={setNewTitle}
          onImportStart={() => setIsImporting(true)}
          onImportEnd={() => setIsImporting(false)}
        />
      </div>

      {newBody && (
        <div className={styles.preview} role="group" aria-label="New text" tabIndex={0}>
          <MarkdownWithTOC body={newBody} />
        </div>
      )}

      <button
        type="button"
        onClick={handleUpdate}
        disabled={
          isUpdating ||
          isImporting ||
          (!newBody && (newTitle === undefined || newTitle.trim() === projectName.trim()))
        }
        className={styles.submit}
      >
        {isUpdating ? 'Saving…' : 'Save changes'}
      </button>
    </section>
  )
}
