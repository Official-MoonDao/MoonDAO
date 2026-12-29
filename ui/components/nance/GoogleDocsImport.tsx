import { useId, useState } from 'react'
import toast from 'react-hot-toast'
import { isUsableDocTitle } from '@/lib/google/docsTitle'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import styles from './GoogleDocsImport.module.css'

interface GoogleDocsImportProps {
  setMarkdown: (markdown: string) => void
  setTitle?: (title: string) => void
  onImportStart?: () => void
  onImportEnd?: () => void
}

export default function GoogleDocsImport({
  setMarkdown,
  setTitle,
  onImportStart,
  onImportEnd,
}: GoogleDocsImportProps) {
  const id = useId()
  const [url, setUrl] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const isValidGoogleDocsUrl = (url: string): boolean => {
    return url.includes('docs.google.com/document/d/') || /^[a-zA-Z0-9_-]{25,}$/.test(url)
  }

  const handleImport = async () => {
    if (!url.trim()) {
      toast.error('Please enter a Google Docs URL', { style: toastStyle })
      return
    }

    if (!isValidGoogleDocsUrl(url)) {
      toast.error('Please enter a valid Google Docs URL', { style: toastStyle })
      return
    }

    setIsLoading(true)
    onImportStart?.()

    try {
      const response = await fetch('/api/google/docs/fetch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url }),
      })

      const data = await response.json().catch(() => null)

      if (!response.ok || !data) {
        throw new Error(data?.error || 'Could not import that document. Please try again.')
      }

      setMarkdown(data.content)

      if (setTitle && isUsableDocTitle(data.title)) {
        setTitle(data.title)
      }

      toast.success('Document imported successfully!', { style: toastStyle })
      setUrl('')
    } catch (error: any) {
      console.error('Error importing Google Doc:', error)
      toast.error(error.message || 'Failed to import document', { style: toastStyle })
    } finally {
      setIsLoading(false)
      onImportEnd?.()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleImport()
    }
  }

  return (
    <div className={styles.import}>
      <label className={styles.label} htmlFor={id}>
        Import from Google Docs
      </label>
      <div className={styles.row}>
        <input
          id={id}
          type="text"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Paste the link to your document"
          aria-describedby={`${id}-hint`}
          disabled={isLoading}
          className={styles.input}
        />
        <button
          type="button"
          onClick={handleImport}
          disabled={isLoading || !url.trim()}
          className={styles.button}
        >
          {isLoading ? 'Importing…' : 'Import'}
        </button>
      </div>
      <p id={`${id}-hint`} className={styles.hint}>
        In Google Docs, set sharing to &quot;Anyone with the link&quot; first.
      </p>
    </div>
  )
}
