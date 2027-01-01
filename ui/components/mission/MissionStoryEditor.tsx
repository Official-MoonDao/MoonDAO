import { SetMarkdown } from '@nance/nance-editor'
import dynamic from 'next/dynamic'
import { useRef, useState } from 'react'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import '@nance/nance-editor/lib/css/dark.css'
import '@nance/nance-editor/lib/css/editor.css'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import form from '../layout/Form.module.css'
import editor from '../nance/FinalReport.module.css'

let setMarkdown: SetMarkdown | undefined

const NanceEditor = dynamic(
  async () => {
    setMarkdown = (await import('@nance/nance-editor')).setMarkdown
    return import('../nance/QuietEditor')
  },
  {
    ssr: false,
    loading: () => <LoadingSpinner />,
  }
)

/** Swaps what is in the open editor. */
export function replaceStory(markdown: string) {
  setMarkdown?.(markdown)
}

type MissionStoryEditorProps = {
  initialValue: string
  onChange: (markdown: string) => void
  onUploading: (uploading: boolean) => void
  error?: string
}

/** The mission's story, with pictures uploaded as they are dropped in. */
export default function MissionStoryEditor({
  initialValue,
  onChange,
  onUploading,
  error,
}: MissionStoryEditorProps) {
  const [uploading, setUploading] = useState(false)
  // The editor keeps the first handler it is given.
  const change = useRef(onChange)
  change.current = onChange
  const [firstValue] = useState(initialValue)

  return (
    <div>
      <div id="mission-description-editor" tabIndex={-1} className={editor.editor}>
        <NanceEditor
          initialValue={firstValue}
          fileUploadExternal={async (file) => {
            try {
              setUploading(true)
              onUploading(true)
              const { url } = await pinBlobOrFile(file)
              return url
            } finally {
              setUploading(false)
              onUploading(false)
            }
          }}
          darkMode={true}
          onEditorChange={(markdown: string) => change.current(markdown)}
        />
        {uploading && (
          <div className={editor.uploading} role="status">
            Uploading your picture. Keep this page open.
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className={form.error}>
          {error}
        </p>
      )}
    </div>
  )
}
