import { useCallback, useEffect, useRef, useState } from 'react'
import {
  computeAutoSquareCrop,
  computeMovedSquareCrop,
  computeResizedSquareCropFromPoint,
  computeResponsiveCropScale,
  computeScaledSquareCrop,
  type ResizeHandle,
  type SquareCropArea,
} from '@/lib/onboarding/cropGeometry'

/** Half of a 44px touch target, so each handle is centred on the crop's edge. */
const HANDLE_OFFSET = -22
const HANDLE_CENTRED = 'calc(50% - 22px)'
/** Below this on-screen size the edge handles would cover the area you drag. */
const MIN_SIZE_FOR_EDGE_HANDLES = 150

const ARROW_DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

interface ImageCropperProps {
  imageUrl: string
  crop?: SquareCropArea
  onChange: (crop: SquareCropArea) => void
}

export default function ImageCropper({ imageUrl, crop, onChange }: ImageCropperProps) {
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [maxPreviewSize, setMaxPreviewSize] = useState(400)
  const containerRef = useRef<HTMLDivElement>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const interactionModeRef = useRef<'drag' | 'resize' | null>(null)
  const resizeHandleRef = useRef<ResizeHandle | null>(null)
  const dragStartRef = useRef({ x: 0, y: 0 })

  const area = crop ?? computeAutoSquareCrop(imageSize)
  // Several pointer moves can arrive before a render, and each builds on the last.
  const areaRef = useRef(area)
  areaRef.current = area

  const minSize = Math.min(imageSize.width, imageSize.height) / 4

  const update = useCallback(
    (next: SquareCropArea) => {
      areaRef.current = next
      onChange(next)
    },
    [onChange]
  )

  useEffect(() => {
    const updateMaxPreview = () =>
      setMaxPreviewSize(
        Math.max(200, Math.min(400, window.innerWidth - 96, window.innerHeight - 300))
      )
    updateMaxPreview()
    window.addEventListener('resize', updateMaxPreview)
    return () => window.removeEventListener('resize', updateMaxPreview)
  }, [])

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (activePointerIdRef.current !== null) return

    const target = e.target as HTMLElement
    const handle = target.closest<HTMLElement>('.resize-handle')?.dataset.handle
    if (handle) {
      interactionModeRef.current = 'resize'
      resizeHandleRef.current = handle as ResizeHandle
    } else if (target.closest('.crop-area')) {
      interactionModeRef.current = 'drag'
    } else {
      return
    }

    e.preventDefault()
    activePointerIdRef.current = e.pointerId
    dragStartRef.current = { x: e.clientX, y: e.clientY }
    try {
      containerRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events or unsupported environments can throw on setPointerCapture
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerId !== activePointerIdRef.current || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    e.preventDefault()

    const scaleX = imageSize.width / rect.width
    const scaleY = imageSize.height / rect.height

    if (interactionModeRef.current === 'resize' && resizeHandleRef.current) {
      update(
        computeResizedSquareCropFromPoint(
          areaRef.current,
          resizeHandleRef.current,
          (e.clientX - rect.left) * scaleX,
          (e.clientY - rect.top) * scaleY,
          imageSize,
          minSize
        )
      )
    } else {
      const deltaX = (e.clientX - dragStartRef.current.x) * scaleX
      const deltaY = (e.clientY - dragStartRef.current.y) * scaleY
      dragStartRef.current = { x: e.clientX, y: e.clientY }
      update(computeMovedSquareCrop(areaRef.current, deltaX, deltaY, imageSize))
    }
  }

  const endPointerInteraction = useCallback((pointerId: number) => {
    if (pointerId !== activePointerIdRef.current) return
    try {
      if (containerRef.current?.hasPointerCapture(pointerId)) {
        containerRef.current.releasePointerCapture(pointerId)
      }
    } catch {
      // Ignore if capture was already released
    }
    activePointerIdRef.current = null
    interactionModeRef.current = null
    resizeHandleRef.current = null
  }, [])

  // A pointer released outside the page must not leave the crop stuck to the cursor.
  useEffect(() => {
    const handleWindowPointerEnd = (e: PointerEvent) => endPointerInteraction(e.pointerId)
    const handleWindowBlur = () => {
      if (activePointerIdRef.current !== null) endPointerInteraction(activePointerIdRef.current)
    }
    window.addEventListener('pointerup', handleWindowPointerEnd)
    window.addEventListener('pointercancel', handleWindowPointerEnd)
    window.addEventListener('blur', handleWindowBlur)
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerEnd)
      window.removeEventListener('pointercancel', handleWindowPointerEnd)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [endPointerInteraction])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const direction = ARROW_DIRECTIONS[e.key]
    if (direction) {
      const step = area.size * (e.shiftKey ? 0.1 : 0.02)
      update(computeMovedSquareCrop(area, direction[0] * step, direction[1] * step, imageSize))
    } else if (e.key === '+' || e.key === '=') {
      update(computeScaledSquareCrop(area, 1.05, imageSize, minSize))
    } else if (e.key === '-' || e.key === '_') {
      update(computeScaledSquareCrop(area, 1 / 1.05, imageSize, minSize))
    } else {
      return
    }
    e.preventDefault()
  }

  const scale = computeResponsiveCropScale(imageSize, maxPreviewSize)
  const handles: ResizeHandle[] =
    area.size * scale < MIN_SIZE_FOR_EDGE_HANDLES
      ? ['nw', 'ne', 'sw', 'se']
      : ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w']

  return (
    <div
      ref={containerRef}
      className="relative mx-auto select-none touch-none"
      style={{ width: imageSize.width * scale, height: imageSize.height * scale }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => endPointerInteraction(e.pointerId)}
      onPointerCancel={(e) => endPointerInteraction(e.pointerId)}
    >
      {/* Clipped separately so the handles below can overhang the image. */}
      <div className="absolute inset-0 overflow-hidden rounded-lg pointer-events-none">
        <img
          src={imageUrl}
          alt=""
          className="h-full w-full"
          draggable={false}
          onLoad={(e) =>
            setImageSize({
              width: e.currentTarget.naturalWidth,
              height: e.currentTarget.naturalHeight,
            })
          }
        />
        <div
          className="absolute shadow-[0_0_0_9999px_rgba(3,5,26,0.72)]"
          style={{
            left: area.x * scale,
            top: area.y * scale,
            width: area.size * scale,
            height: area.size * scale,
          }}
        />
      </div>

      {imageSize.width > 0 && (
        <div
          className="crop-area absolute z-10 cursor-move touch-none border-2 border-white outline-none focus-visible:ring-4 focus-visible:ring-[#ffce5c]"
          data-testid="crop-area"
          role="group"
          aria-roledescription="crop area"
          aria-label="Crop. Use the arrow keys to move it, and plus or minus to resize it."
          tabIndex={0}
          onKeyDown={handleKeyDown}
          style={{
            left: area.x * scale,
            top: area.y * scale,
            width: area.size * scale,
            height: area.size * scale,
          }}
        >
          {handles.map((handle) => {
            const isCorner = handle.length === 2
            return (
              <div
                key={handle}
                className="resize-handle absolute flex h-11 w-11 items-center justify-center touch-none"
                data-handle={handle}
                style={{
                  ...(handle.includes('n') && { top: HANDLE_OFFSET }),
                  ...(handle.includes('s') && { bottom: HANDLE_OFFSET }),
                  ...(handle.includes('w') && { left: HANDLE_OFFSET }),
                  ...(handle.includes('e') && { right: HANDLE_OFFSET }),
                  ...((handle === 'e' || handle === 'w') && { top: HANDLE_CENTRED }),
                  ...((handle === 'n' || handle === 's') && { left: HANDLE_CENTRED }),
                  cursor: `${handle}-resize`,
                }}
              >
                <span
                  className={`pointer-events-none rounded-full bg-white shadow ${
                    isCorner ? 'h-4 w-4' : 'h-2.5 w-2.5'
                  }`}
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
