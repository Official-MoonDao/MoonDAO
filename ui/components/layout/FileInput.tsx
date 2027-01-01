import { useCallback, useId, useState } from 'react'
import toast from 'react-hot-toast'
import { isImageBlank } from '@/lib/utils/images'
import { fitImage, cropImage } from '@/lib/utils/images'
import Tooltip from './Tooltip'
import form from './Form.module.css'

type FileInputProps = {
  id?: string
  file?: File | undefined
  uri?: string
  label?: string
  setFile: Function
  noBlankImages?: boolean
  dimensions?: number[]
  crop?: boolean
  accept?: string
  acceptText?: string
  tooltip?: string
}

export default function FileInput({
  id,
  label,
  file,
  uri,
  setFile,
  noBlankImages,
  dimensions,
  crop,
  accept = 'image/*',
  acceptText = '',
  tooltip,
}: FileInputProps) {
  const reactId = useId()
  const inputId = id || `file-upload-${reactId}`
  const [fileName, setFileName] = useState(uri ? uri : file?.name || '')
  const [isDragOver, setIsDragOver] = useState(false)

  const processFile = useCallback(
    async (selectedFile: File) => {
      const chosenFileName = selectedFile?.name.slice(0, 28) || ''
      if (noBlankImages && (await isImageBlank(selectedFile))) {
        return toast.error('That image is blank. Choose another one.')
      }
      setFileName(chosenFileName)
      if (dimensions) {
        const resizedImage = crop
          ? await cropImage(selectedFile, dimensions[0], dimensions[1])
          : await fitImage(selectedFile, dimensions[0], dimensions[1])
        setFile(resizedImage)
      } else {
        setFile(selectedFile)
      }
    },
    [noBlankImages, dimensions, crop, setFile]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const droppedFile = e.dataTransfer.files[0]
      if (!droppedFile) return

      // Validate file type against accept prop
      const acceptedTypes = accept.split(',').map((t) => t.trim())
      const fileType = droppedFile.type
      const fileExt = '.' + droppedFile.name.split('.').pop()?.toLowerCase()
      const isAccepted = acceptedTypes.some((a) => {
        if (a === '*' || a === '*/*') return true
        if (a.endsWith('/*')) return fileType.startsWith(a.replace('/*', '/'))
        if (a.startsWith('.')) return fileExt === a.toLowerCase()
        return fileType === a
      })

      if (!isAccepted) {
        return toast.error('That file type does not work here. Choose a different file.')
      }

      processFile(droppedFile)
    },
    [processFile, accept]
  )

  return (
    <div className="relative w-full">
      {(label || tooltip) && (
        <div className="flex items-center gap-2">
          {label && <span className={form.label}>{label}</span>}
          {tooltip && <Tooltip text={tooltip}>?</Tooltip>}
        </div>
      )}
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragOver(true)
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={form.upload}
        data-over={isDragOver}
      >
        <input
          type="file"
          accept={accept}
          aria-label={label}
          onChange={async (e: any) => {
            const file = e.target.files[0]
            if (file) processFile(file)
            // Choosing the same file again should count as a change.
            e.target.value = ''
          }}
          className="sr-only"
          id={inputId}
        />
        {fileName ? (
          <>
            <strong>{fileName}</strong>
            <span>
              Drop another here, or <u>choose one</u>
            </span>
          </>
        ) : (
          <>
            <span>
              Drop your image here or <u>browse</u>
            </span>
            {acceptText && <span>{acceptText}</span>}
          </>
        )}
      </label>
    </div>
  )
}
