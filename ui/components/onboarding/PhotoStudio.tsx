import { CameraIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { trackCitizenPhotoUploaded } from '@/lib/analytics/ga4'
import { useAstronautPortrait } from '@/lib/image-generator/useAstronautPortrait'
import { AUTO_CROP_OBJECT_POSITION, type SquareCropArea } from '@/lib/onboarding/cropGeometry'
import { createSquarePhoto } from '@/lib/onboarding/squarePhoto'
import { useObjectUrl } from '@/lib/onboarding/useObjectUrl'
import PhotoAdjustSheet from './PhotoAdjustSheet'

/** iOS converts HEIC to JPEG only when HEIC is absent from the accepted types. */
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp'
const UNREADABLE_PHOTO = 'We could not open that file. Try a JPEG, PNG or WebP photo.'
const LONG_WAIT_MS = 15_000
/** Start and Cancel share a button, so a double tap must not cancel. */
const CANCEL_GUARD_MS = 600

const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black'
const QUIET_BUTTON = `min-h-[44px] rounded-full px-4 text-sm font-medium text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`
const PILL_BUTTON = `inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`

type View = 'photo' | 'portrait'

type Studio = {
  /** The file as picked, kept so the crop can be adjusted without losing pixels. */
  source?: File
  crop?: SquareCropArea
  photo?: File
  portrait?: File
  view: View
}

const EMPTY_STUDIO: Studio = { view: 'photo' }

/** A finished portrait handed back by the parent, for example after a redirect. */
const isPortraitFile = (file: File) => file.name.startsWith('astronaut-portrait.')

function studioFromFile(file?: File): Studio {
  if (!file) return EMPTY_STUDIO
  if (isPortraitFile(file)) return { portrait: file, view: 'portrait' }
  return { source: file, photo: file, view: 'photo' }
}

export interface PhotoStudioProps {
  /** Pass back the same File that `onPhotoChange` gave you. Any other File resets the studio. */
  photo?: File
  onPhotoChange: (photo?: File) => void
  /** Shown while there is no photo. */
  fallbackUrl: string
  size?: 'card' | 'panel'
  disabled?: boolean
  allowPortrait?: boolean
  onGeneratingChange?: (generating: boolean) => void
  emptyLabel?: string
  /** Analytics only. */
  hadExistingProfile?: boolean
  children?: (parts: { frame: ReactNode; controls: ReactNode }) => ReactNode
}

function PhotoLayer({ file, visible, fade }: { file: File; visible: boolean; fade: string }) {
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
      className={`absolute inset-0 h-full w-full object-cover transition-opacity motion-reduce:transition-none ${fade} ${
        visible && loaded ? 'opacity-100' : 'opacity-0'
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
  allowPortrait = true,
  onGeneratingChange,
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
  const generationStartedAtRef = useRef(0)

  const portraits = useAstronautPortrait({ enabled: allowPortrait })
  const { cancel: cancelPortrait } = portraits
  const isGenerating = portraits.status === 'generating'

  // A portrait can finish many parent renders after it was asked for.
  const onPhotoChangeRef = useRef(onPhotoChange)
  onPhotoChangeRef.current = onPhotoChange
  const emit = (next?: File) => {
    lastPhotoRef.current = next
    onPhotoChangeRef.current(next)
  }

  useEffect(() => {
    if (photo === lastPhotoRef.current) return
    lastPhotoRef.current = photo
    selectionRef.current++
    cancelPortrait()
    setIncoming(undefined)
    setFileError(undefined)
    setIsAdjusting(false)
    setStudio(studioFromFile(photo))
  }, [photo, cancelPortrait])

  useEffect(
    () => () => {
      selectionRef.current++
    },
    []
  )

  const onGeneratingChangeRef = useRef(onGeneratingChange)
  onGeneratingChangeRef.current = onGeneratingChange
  useEffect(() => {
    if (!isGenerating) return
    onGeneratingChangeRef.current?.(true)
    return () => onGeneratingChangeRef.current?.(false)
  }, [isGenerating])

  const choosePhoto = async (source: File) => {
    const selection = ++selectionRef.current
    cancelPortrait()
    setFileError(undefined)
    setIncoming(source)
    try {
      const { file, crop } = await createSquarePhoto(source)
      if (selection !== selectionRef.current) return
      setStudio({ source, crop, photo: file, view: 'photo' })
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
      cancelPortrait()
      setStudio((prev) => ({ ...prev, crop, photo: file, view: 'photo' }))
      emit(file)
    } catch {
      if (selection === selectionRef.current) setFileError(UNREADABLE_PHOTO)
    }
  }

  const removePhoto = () => {
    selectionRef.current++
    cancelPortrait()
    setFileError(undefined)
    setIsAdjusting(false)
    setStudio(EMPTY_STUDIO)
    emit(undefined)
  }

  const showView = (view: View) => {
    const file = studio[view]
    if (!file || view === studio.view) return
    setStudio((prev) => ({ ...prev, view }))
    emit(file)
  }

  const makePortrait = async () => {
    if (!studio.photo) return
    generationStartedAtRef.current = Date.now()
    setFileError(undefined)
    const portrait = await portraits.generate(studio.photo)
    if (!portrait) return
    setStudio((prev) => ({ ...prev, portrait, view: 'portrait' }))
    emit(portrait)
  }

  const cancelByHand = () => {
    if (Date.now() - generationStartedAtRef.current > CANCEL_GUARD_MS) cancelPortrait()
  }

  const acceptsPaste = !disabled && !isAdjusting
  const choosePhotoRef = useRef(choosePhoto)
  choosePhotoRef.current = choosePhoto
  const handlePaste = useCallback((e: ClipboardEvent) => {
    const file = firstImage(e.clipboardData?.files)
    if (!file || e.defaultPrevented) return
    // The studio can stay mounted, but hidden, while a portrait finishes.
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
  const hasImage = Boolean(basePhoto || studio.portrait)
  const showsPortrait = studio.view === 'portrait' && !incoming
  const canMakePortrait = portraits.available && Boolean(studio.photo)
  const errorMessage = fileError ?? portraits.error
  const waitMessage =
    portraits.elapsedMs >= LONG_WAIT_MS
      ? 'Taking a little longer than usual. You can keep going.'
      : 'About 10 seconds. You can keep going.'

  const announcement = isGenerating
    ? 'Making your astronaut portrait.'
    : errorMessage || (portraits.status === 'ready' ? 'Your astronaut portrait is ready.' : '')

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
        {!studio.portrait && (
          <img
            src={fallbackUrl}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        {basePhoto && <PhotoLayer file={basePhoto} visible fade="duration-150" />}
        {studio.portrait && (
          <PhotoLayer
            key={studio.portrait.lastModified}
            file={studio.portrait}
            visible={showsPortrait}
            fade="duration-700"
          />
        )}

        {isGenerating && (
          <span
            className="absolute inset-0 overflow-hidden bg-black/25"
            data-testid="photo-shimmer"
            aria-hidden
          >
            <span className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/30 to-transparent motion-reduce:hidden" />
          </span>
        )}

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

  const canSwitchViews = Boolean(studio.photo && studio.portrait) && !isGenerating
  // Offered in both views, so the toggle does not move as it is used.
  const canAdjust = Boolean(studio.source) && !isGenerating
  const hasControls = isGenerating || canMakePortrait || canSwitchViews || canAdjust || errorMessage

  const controls = hasControls ? (
    <div
      className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2"
      data-testid="photo-controls"
    >
      {(isGenerating || errorMessage) && (
        <p key="message" className="px-2 text-center text-sm text-white/70">
          {isGenerating ? waitMessage : errorMessage}
        </p>
      )}
      {canSwitchViews && (
        <div
          key="views"
          role="group"
          aria-label="Choose a picture"
          className="flex rounded-full bg-white/5 ring-1 ring-white/10"
        >
          {(['photo', 'portrait'] as const).map((view) => (
            <button
              key={view}
              type="button"
              disabled={disabled}
              aria-pressed={studio.view === view}
              onClick={() => showView(view)}
              className={`min-h-[44px] rounded-full px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed ${FOCUS_RING} ${
                studio.view === view ? 'bg-white/20 text-white' : 'text-white/60 hover:text-white'
              }`}
            >
              {view === 'photo' ? 'Photo' : 'Astronaut'}
            </button>
          ))}
        </div>
      )}
      {(isGenerating || canMakePortrait) && (
        // One element for every state, so keyboard focus is never lost.
        <button
          key="portrait"
          type="button"
          disabled={disabled && !isGenerating}
          onClick={isGenerating ? cancelByHand : makePortrait}
          className={
            isGenerating || studio.portrait || portraits.status === 'error'
              ? QUIET_BUTTON
              : PILL_BUTTON
          }
        >
          {isGenerating ? (
            'Cancel'
          ) : studio.portrait || portraits.status === 'error' ? (
            'Try again'
          ) : (
            <>
              <SparklesIcon className="h-4 w-4" aria-hidden />
              Make me an astronaut
            </>
          )}
        </button>
      )}
      {canAdjust && (
        <button
          key="adjust"
          type="button"
          disabled={disabled}
          onClick={() => setIsAdjusting(true)}
          className={QUIET_BUTTON}
        >
          Adjust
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
        {announcement}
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
