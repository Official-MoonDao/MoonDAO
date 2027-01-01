import { CameraIcon } from '@heroicons/react/24/outline'
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { trackCitizenPhotoUploaded } from '@/lib/analytics/ga4'
import { AUTO_CROP_OBJECT_POSITION, type SquareCropArea } from '@/lib/onboarding/cropGeometry'
import { createSquarePhoto } from '@/lib/onboarding/squarePhoto'
import { useObjectUrl } from '@/lib/onboarding/useObjectUrl'
import form from '@/components/layout/Form.module.css'
import PhotoAdjustSheet from './PhotoAdjustSheet'
import FlowButton from './flow/FlowButton'
import styles from './Pass.module.css'

/** iOS converts HEIC to JPEG only when HEIC is absent from the accepted types. */
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp'
const UNREADABLE_PHOTO = 'We could not open that file. Try a JPEG, PNG or WebP photo.'

/** Shown when a saved photo no longer loads. */
const NO_PHOTO = '/assets/citizen-default.webp'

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
  /** The fallback is a photo they saved before. */
  fallbackIsTheirs?: boolean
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
      className={`transition-opacity duration-150 motion-reduce:transition-none ${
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
  fallbackIsTheirs = false,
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
  const [brokenUrl, setBrokenUrl] = useState<string>()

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
    // The button that opened the pop-up is gone, so focus goes to the frame.
    requestAnimationFrame(() => frameRef.current?.focus())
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
      className={styles.frame}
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
        data-over={isDragOver || undefined}
        onClick={() => inputRef.current?.click()}
        className={styles.pick}
      >
        <img
          src={brokenUrl === fallbackUrl ? NO_PHOTO : fallbackUrl}
          alt=""
          draggable={false}
          onError={() => setBrokenUrl(fallbackUrl)}
        />
        {basePhoto && <PhotoLayer file={basePhoto} />}

        {disabled ? null : hasImage || fallbackIsTheirs ? (
          <span className={styles.badge}>
            <CameraIcon aria-hidden />
          </span>
        ) : (
          <span className={styles.tag}>
            <CameraIcon aria-hidden />
            {emptyLabel}
          </span>
        )}
      </button>
    </div>
  )

  const canAdjust = Boolean(studio.source)
  const controls =
    canAdjust || fileError ? (
      <div className={styles.controls} data-testid="photo-controls">
        {fileError && (
          <p role="alert" data-tone="bad" className={`${form.notice} w-full`}>
            {fileError}
          </p>
        )}
        {canAdjust && (
          <FlowButton variant="small" disabled={disabled} onClick={() => setIsAdjusting(true)}>
            Adjust photo
          </FlowButton>
        )}
      </div>
    ) : null

  return (
    <>
      {children ? (
        children({ frame, controls })
      ) : (
        <div className={`mx-auto w-full ${size === 'card' ? 'max-w-[160px]' : 'max-w-xs'}`}>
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
          onDone={applyCrop}
          onRemove={removePhoto}
          onClose={() => setIsAdjusting(false)}
        />
      )}
    </>
  )
}
