import { CameraIcon } from '@heroicons/react/24/outline'
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { trackCitizenPhotoUploaded } from '@/lib/analytics/ga4'
import { AUTO_CROP_OBJECT_POSITION, type SquareCropArea } from '@/lib/onboarding/cropGeometry'
import { createSquarePhoto } from '@/lib/onboarding/squarePhoto'
import { useObjectUrl } from '@/lib/onboarding/useObjectUrl'
import PhotoAdjustSheet from './PhotoAdjustSheet'

/** iOS converts HEIC to JPEG only when HEIC is absent from the accepted types. */
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp'
const UNREADABLE_PHOTO = 'We could not open that file. Try a JPEG, PNG or WebP photo.'

const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black'
const QUIET_BUTTON = `min-h-[44px] rounded-full px-4 text-sm font-medium text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`

type Studio = {
  /** The file as picked, kept so the crop can be adjusted without losing pixels. */
  source?: File
  crop?: SquareCropArea
  photo?: File
}

const studioFromFile = (file?: File): Studio => (file ? { source: file, photo: file } : {})

export interface PhotoStudioProps {
  /** Pass back the same File that `onPhotoChange` gave you. Any other File resets the studio. */
  photo?: File
  onPhotoChange: (photo?: File) => void
  /** Shown while there is no photo. */
  fallbackUrl: string
  size?: 'card' | 'panel'
  disabled?: boolean
  emptyLabel?: string
  /** Analytics only. */
  hadExistingProfile?: boolean
  children?: (parts: { frame: ReactNode; controls: ReactNode }) => ReactNode
}

function PhotoLayer({ file }: { file: File }) {
  const url = useObjectUrl(file)
  const [loaded, setLoaded] = useState(false)
  if (!url) return null
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onLoad={() => setLoaded(true)}
      style={{ objectPosition: AUTO_CROP_OBJECT_POSITION }}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 motion-reduce:transition-none ${
        loaded ? 'opacity-100' : 'opacity-0'
      }`}
    />
  )
}

function firstImage(files?: FileList | null): File | undefined {
  return Array.from(files ?? []).find((file) => file.type.startsWith('image/'))
}

export default function PhotoStudio({
  photo,
  onPhotoChange,
  fallbackUrl,
  size = 'panel',
  disabled = false,
  emptyLabel = 'Add photo',
  hadExistingProfile = false,
  children,
}: PhotoStudioProps) {
  const [studio, setStudio] = useState<Studio>(() => studioFromFile(photo))
  const [incoming, setIncoming] = useState<File>()
  const [fileError, setFileError] = useState<string>()
  const [isAdjusting, setIsAdjusting] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const frameRef = useRef<HTMLButtonElement>(null)
  const lastPhotoRef = useRef(photo)
  const selectionRef = useRef(0)

  const emit = (next?: File) => {
    lastPhotoRef.current = next
    onPhotoChange(next)
  }

  useEffect(() => {
    if (photo === lastPhotoRef.current) return
    lastPhotoRef.current = photo
    selectionRef.current++
    setIncoming(undefined)
    setFileError(undefined)
    setIsAdjusting(false)
    setStudio(studioFromFile(photo))
  }, [photo])

  useEffect(
    () => () => {
      selectionRef.current++
    },
    []
  )

  const choosePhoto = async (source: File) => {
    const selection = ++selectionRef.current
    setFileError(undefined)
    setIncoming(source)
    try {
      const { file, crop } = await createSquarePhoto(source)
      if (selection !== selectionRef.current) return
      setStudio({ source, crop, photo: file })
      emit(file)
      trackCitizenPhotoUploaded({ photo_ready: 'crop', had_existing_profile: hadExistingProfile })
    } catch {
      if (selection === selectionRef.current) setFileError(UNREADABLE_PHOTO)
    } finally {
      if (selection === selectionRef.current) setIncoming(undefined)
    }
  }

  const applyCrop = async (crop?: SquareCropArea) => {
    setIsAdjusting(false)
    if (!studio.source || !crop) return
    const selection = ++selectionRef.current
    try {
      const { file } = await createSquarePhoto(studio.source, { crop })
      if (selection !== selectionRef.current) return
      setStudio((prev) => ({ ...prev, crop, photo: file }))
      emit(file)
    } catch {
      if (selection === selectionRef.current) setFileError(UNREADABLE_PHOTO)
    }
  }

  const removePhoto = () => {
    selectionRef.current++
    setFileError(undefined)
    setIsAdjusting(false)
    setStudio({})
    emit(undefined)
  }

  const acceptsPaste = !disabled && !isAdjusting
  const choosePhotoRef = useRef(choosePhoto)
  choosePhotoRef.current = choosePhoto
  const handlePaste = useCallback((e: ClipboardEvent) => {
    const file = firstImage(e.clipboardData?.files)
    if (!file || e.defaultPrevented) return
    // The studio can stay mounted while it is hidden.
    if (!frameRef.current?.getClientRects().length) return
    // Text copied from a document often carries a picture of itself.
    const isTextField =
      e.target instanceof HTMLElement &&
      e.target.matches('input, textarea, [contenteditable], [contenteditable] *')
    if (isTextField && e.clipboardData?.getData('text/plain')) return
    e.preventDefault()
    choosePhotoRef.current(file)
  }, [])
  useEffect(() => {
    if (!acceptsPaste) return
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [acceptsPaste, handlePaste])

  const basePhoto = incoming ?? studio.photo
  const hasImage = Boolean(basePhoto)

  const frame = (
    <div
      className="relative aspect-square w-full"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setIsDragOver(!disabled)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragOver(false)
      }}
      onDrop={(e) => {
        // Without this the browser would leave the page to open the file.
        e.preventDefault()
        setIsDragOver(false)
        const file = e.dataTransfer.files[0]
        if (file && !disabled) choosePhoto(file)
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        disabled={disabled}
        data-testid="photo-input"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Cleared so that picking the same file again still fires a change.
          e.target.value = ''
          if (file) choosePhoto(file)
        }}
      />
      <button
        ref={frameRef}
        type="button"
        disabled={disabled}
        aria-label={hasImage ? 'Change photo' : emptyLabel}
        data-testid="photo-frame"
        onClick={() => inputRef.current?.click()}
        className={`group absolute inset-0 overflow-hidden bg-white/5 ring-1 transition-shadow disabled:cursor-not-allowed ${
          size === 'card' ? 'rounded-xl' : 'rounded-2xl'
        } ${
          isDragOver ? 'ring-2 ring-blue-400' : 'ring-white/15 hover:ring-white/40'
        } ${FOCUS_RING}`}
      >
        <img
          src={fallbackUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {basePhoto && <PhotoLayer file={basePhoto} />}

        {disabled ? null : hasImage ? (
          <span className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
            <CameraIcon className="h-4 w-4" aria-hidden />
          </span>
        ) : (
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-black/60 px-2 py-2 text-xs font-medium text-white">
            <CameraIcon className="h-4 w-4 shrink-0" aria-hidden />
            {emptyLabel}
          </span>
        )}
      </button>
    </div>
  )

  const canAdjust = Boolean(studio.source)
  const controls =
    canAdjust || fileError ? (
      <div
        className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2"
        data-testid="photo-controls"
      >
        {fileError && <p className="px-2 text-center text-sm text-white/70">{fileError}</p>}
        {canAdjust && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsAdjusting(true)}
            className={QUIET_BUTTON}
          >
            Adjust photo
          </button>
        )}
      </div>
    ) : null

  return (
    <>
      {children ? (
        children({ frame, controls })
      ) : (
        <div
          className={`mx-auto flex w-full flex-col gap-3 ${
            size === 'card' ? 'max-w-[160px]' : 'max-w-xs'
          }`}
        >
          {frame}
          {controls}
        </div>
      )}
      <span role="status" className="sr-only">
        {fileError}
      </span>
      {isAdjusting && studio.source && (
        <PhotoAdjustSheet
          photo={studio.source}
          initialCrop={studio.crop}
          fallbackFocusRef={frameRef}
          onDone={applyCrop}
          onRemove={removePhoto}
          onClose={() => setIsAdjusting(false)}
        />
      )}
    </>
  )
}
