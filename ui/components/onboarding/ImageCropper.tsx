import { useState, useRef, useEffect, useCallback } from 'react'
import {
  computeMovedSquareCrop,
  computeResizedSquareCropFromPoint,
  computeResponsiveCropScale,
  type ResizeHandle as CropResizeHandle,
} from '@/lib/onboarding/cropGeometry'
import { cropImageWithCoordinates } from '@/lib/utils/images'

interface ImageCropperProps {
  image: File
  onCrop: (croppedFile: File) => void
  onCancel: () => void
}

type ResizeHandle = CropResizeHandle | null

export default function ImageCropper({
  image,
  onCrop,
  onCancel,
}: ImageCropperProps) {
  const [cropArea, setCropArea] = useState({
    x: 0,
    y: 0,
    size: 200,
  })
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [maxPreviewSize, setMaxPreviewSize] = useState(400)
  const imageRef = useRef<HTMLImageElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const interactionModeRef = useRef<'drag' | 'resize' | null>(null)
  const resizeHandleRef = useRef<ResizeHandle>(null)
  const dragStartRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const updateMaxPreview = () => {
      if (typeof window === 'undefined') return
      setMaxPreviewSize(Math.min(400, Math.max(240, window.innerWidth - 48)))
    }
    updateMaxPreview()
    window.addEventListener('resize', updateMaxPreview)
    return () => window.removeEventListener('resize', updateMaxPreview)
  }, [])

  useEffect(() => {
    const objectUrl = URL.createObjectURL(image)
    setImageUrl(objectUrl)

    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      setImageSize({ width: img.width, height: img.height })

      // Initialize crop area as largest possible square (full width or height)
      const minDimension = Math.min(img.width, img.height)

      setCropArea({
        x: (img.width - minDimension) / 2,
        y: (img.height - minDimension) / 2,
        size: minDimension,
      })
    }
    img.src = objectUrl

    return () => {
      cancelled = true
      URL.revokeObjectURL(objectUrl)
    }
  }, [image])

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (activePointerIdRef.current !== null) return

    const target = e.target as HTMLElement | null
    const handleEl = target?.closest('.resize-handle') as HTMLElement | null
    const cropEl = target?.closest('.crop-area') as HTMLElement | null

    if (handleEl?.dataset.handle) {
      interactionModeRef.current = 'resize'
      resizeHandleRef.current = handleEl.dataset.handle as CropResizeHandle
    } else if (cropEl) {
      interactionModeRef.current = 'drag'
      resizeHandleRef.current = null
    } else {
      return
    }

    e.preventDefault()
    e.stopPropagation()

    activePointerIdRef.current = e.pointerId
    dragStartRef.current = { x: e.clientX, y: e.clientY }

    try {
      containerRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // Synthetic events or unsupported environments can throw on setPointerCapture
    }
  }, [])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerIdRef.current === null || e.pointerId !== activePointerIdRef.current) return
      if (!containerRef.current || imageSize.width <= 0 || imageSize.height <= 0) return

      e.preventDefault()

      const rect = containerRef.current.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return

      const scaleX = imageSize.width / rect.width
      const scaleY = imageSize.height / rect.height

      if (interactionModeRef.current === 'resize' && resizeHandleRef.current) {
        const imageX = (e.clientX - rect.left) * scaleX
        const imageY = (e.clientY - rect.top) * scaleY
        const handle = resizeHandleRef.current
        setCropArea((prev) =>
          computeResizedSquareCropFromPoint(prev, handle, imageX, imageY, imageSize, 50)
        )
      } else if (interactionModeRef.current === 'drag') {
        const deltaX = (e.clientX - dragStartRef.current.x) * scaleX
        const deltaY = (e.clientY - dragStartRef.current.y) * scaleY
        dragStartRef.current = { x: e.clientX, y: e.clientY }
        setCropArea((prev) => computeMovedSquareCrop(prev, deltaX, deltaY, imageSize))
      }
    },
    [imageSize]
  )

  const endPointerInteraction = useCallback((pointerId?: number) => {
    if (pointerId !== undefined) {
      try {
        if (containerRef.current?.hasPointerCapture(pointerId)) {
          containerRef.current.releasePointerCapture(pointerId)
        }
      } catch {
        // Ignore if capture was already released
      }
    }

    activePointerIdRef.current = null
    interactionModeRef.current = null
    resizeHandleRef.current = null
  }, [])

  const handlePointerUpOrCancel = useCallback(
    (e: React.PointerEvent) => {
      if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return
      endPointerInteraction(e.pointerId)
    },
    [endPointerInteraction]
  )

  useEffect(() => {
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (activePointerIdRef.current === null || e.pointerId !== activePointerIdRef.current) return
      endPointerInteraction(e.pointerId)
    }
    const handleWindowBlur = () => {
      if (activePointerIdRef.current !== null) {
        endPointerInteraction(activePointerIdRef.current)
      }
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

  const handleCrop = async () => {
    try {
      const croppedFile = await cropImageWithCoordinates(
        image,
        cropArea.x,
        cropArea.y,
        cropArea.size
      )
      onCrop(croppedFile)
    } catch (error) {
      console.error('Error cropping image:', error)
    }
  }

  const scale = computeResponsiveCropScale(imageSize, maxPreviewSize)

  return (
    <div className="flex flex-col">
      <h3 className="text-xl font-bold mb-4 text-white">Crop Your Image</h3>

      <div className="mb-4">
        <p className="text-sm text-white/60 mb-2">
          Drag the crop area to move it, or drag the handles to resize
        </p>
      </div>

      <div className="p-5 mx-auto mb-4 overflow-visible">
        <div
          ref={containerRef}
          className="relative border-2 border-white/20 rounded-xl overflow-visible select-none touch-none"
          style={{
            width: imageSize.width * scale,
            height: imageSize.height * scale,
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onLostPointerCapture={handlePointerUpOrCancel}
        >
          <div className="absolute inset-0 overflow-hidden rounded-[10px] pointer-events-none select-none">
            {imageUrl && (
              <img
                ref={imageRef}
                src={imageUrl}
                alt="Crop preview"
                className="w-full h-full object-contain select-none pointer-events-none"
                draggable={false}
              />
            )}

            {/* Dark overlay */}
            {imageSize.width > 0 && (
              <div className="absolute inset-0 pointer-events-none select-none">
                <div
                  className="absolute bg-black/50 select-none"
                  style={{
                    left: 0,
                    top: 0,
                    width: cropArea.x * scale,
                    height: imageSize.height * scale,
                  }}
                />
                <div
                  className="absolute bg-black/50 select-none"
                  style={{
                    left: (cropArea.x + cropArea.size) * scale,
                    top: 0,
                    width: (imageSize.width - cropArea.x - cropArea.size) * scale,
                    height: imageSize.height * scale,
                  }}
                />
                <div
                  className="absolute bg-black/50 select-none"
                  style={{
                    left: cropArea.x * scale,
                    top: 0,
                    width: cropArea.size * scale,
                    height: cropArea.y * scale,
                  }}
                />
                <div
                  className="absolute bg-black/50 select-none"
                  style={{
                    left: cropArea.x * scale,
                    top: (cropArea.y + cropArea.size) * scale,
                    width: cropArea.size * scale,
                    height: (imageSize.height - cropArea.y - cropArea.size) * scale,
                  }}
                />
              </div>
            )}
          </div>

          {/* Crop overlay (above overflow-hidden wrapper so 36px touch handles are never clipped) */}
          {imageSize.width > 0 && (
            <div
              className="crop-area absolute z-10 border-2 border-blue-400 bg-blue-400/20 cursor-move rounded-lg select-none touch-none"
              style={{
                left: cropArea.x * scale,
                top: cropArea.y * scale,
                width: cropArea.size * scale,
                height: cropArea.size * scale,
              }}
              onPointerDown={handlePointerDown}
            >
              {/* Corner handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((handle) => (
                <div
                  key={handle}
                  className="resize-handle absolute flex items-center justify-center w-9 h-9 select-none touch-none"
                  data-handle={handle}
                  style={{
                    top: handle.includes('n') ? -18 : undefined,
                    bottom: handle.includes('s') ? -18 : undefined,
                    left: handle.includes('w') ? -18 : undefined,
                    right: handle.includes('e') ? -18 : undefined,
                    cursor: `${handle}-resize`,
                  }}
                  onPointerDown={handlePointerDown}
                >
                  <span className="pointer-events-none w-3.5 h-3.5 bg-blue-400 border border-white rounded-full shadow" />
                </div>
              ))}

              {/* Edge handles */}
              {(['n', 's', 'e', 'w'] as const).map((handle) => (
                <div
                  key={handle}
                  className="resize-handle absolute flex items-center justify-center w-9 h-9 select-none touch-none"
                  data-handle={handle}
                  style={{
                    top: handle === 'n' ? -18 : handle === 's' ? undefined : '50%',
                    bottom: handle === 's' ? -18 : undefined,
                    left: handle === 'w' ? -18 : handle === 'e' ? undefined : '50%',
                    right: handle === 'e' ? -18 : undefined,
                    transform:
                      handle === 'n' || handle === 's'
                        ? 'translateX(-50%)'
                        : 'translateY(-50%)',
                    cursor: `${handle}-resize`,
                  }}
                  onPointerDown={handlePointerDown}
                >
                  <span className="pointer-events-none w-3 h-3 bg-blue-400 border border-white rounded-full shadow" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-4 justify-end">
        <button
          onClick={onCancel}
          className="px-4 py-2 bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg hover:bg-white/20 text-white transition-colors select-none"
        >
          Cancel
        </button>
        <button
          onClick={handleCrop}
          className="px-4 py-2 bg-blue-500/80 backdrop-blur-sm border border-blue-400/50 rounded-lg hover:bg-blue-500 text-white transition-colors select-none"
        >
          Crop Image
        </button>
      </div>
    </div>
  )
}
