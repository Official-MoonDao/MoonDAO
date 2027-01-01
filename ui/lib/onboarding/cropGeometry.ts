export interface SquareCropArea {
  x: number
  y: number
  size: number
}

export interface CropArea {
  x: number
  y: number
  width: number
  height: number
}

export interface ImageDimensions {
  width: number
  height: number
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export function clampCropValue(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.max(min, Math.min(max, value))
}

/** Faces usually sit above the middle of a portrait photo. */
const AUTO_CROP_VERTICAL_BIAS = 0.35

/** CSS that frames an uncropped image exactly as `computeAutoSquareCrop` will crop it. */
export const AUTO_CROP_OBJECT_POSITION = `50% ${AUTO_CROP_VERTICAL_BIAS * 100}%`

export function computeAutoSquareCrop({ width, height }: ImageDimensions): SquareCropArea {
  const size = Math.min(width, height)
  return { x: (width - size) / 2, y: (height - size) * AUTO_CROP_VERTICAL_BIAS, size }
}

/** Grow or shrink a square crop around its own centre, inside the image bounds. */
export function computeScaledSquareCrop(
  crop: SquareCropArea,
  factor: number,
  imageSize: ImageDimensions,
  minSize: number = 50
): SquareCropArea {
  if (imageSize.width <= 0 || imageSize.height <= 0) return crop
  const maxSize = Math.min(imageSize.width, imageSize.height)
  const size = clampCropValue(crop.size * factor, Math.min(minSize, maxSize), maxSize)
  const shift = (crop.size - size) / 2
  return computeMovedSquareCrop({ ...crop, size }, shift, shift, imageSize)
}

/**
 * Translate a square crop area by a natural-pixel delta while keeping it inside
 * the image bounds.
 */
export function computeMovedSquareCrop(
  crop: SquareCropArea,
  deltaNaturalX: number,
  deltaNaturalY: number,
  imageSize: ImageDimensions
): SquareCropArea {
  if (imageSize.width <= 0 || imageSize.height <= 0) return crop
  const maxX = Math.max(0, imageSize.width - crop.size)
  const maxY = Math.max(0, imageSize.height - crop.size)
  return {
    ...crop,
    x: clampCropValue(crop.x + deltaNaturalX, 0, maxX),
    y: clampCropValue(crop.y + deltaNaturalY, 0, maxY),
  }
}

/**
 * Resize a square crop area toward a pointer position in natural image pixels.
 */
export function computeResizedSquareCropFromPoint(
  prev: SquareCropArea,
  handle: ResizeHandle,
  imageX: number,
  imageY: number,
  imageSize: ImageDimensions,
  minSize: number = 50
): SquareCropArea {
  if (imageSize.width <= 0 || imageSize.height <= 0) return prev
  const maxPossibleSize = Math.min(imageSize.width, imageSize.height)
  const effectiveMin = Math.min(minSize, maxPossibleSize)

  const rightEdge = prev.x + prev.size
  const bottomEdge = prev.y + prev.size

  let newX = prev.x
  let newY = prev.y
  let newSize = prev.size

  switch (handle) {
    case 'nw': {
      const maxSize = Math.min(rightEdge, bottomEdge)
      newSize = clampCropValue(Math.min(rightEdge - imageX, bottomEdge - imageY), effectiveMin, maxSize)
      newX = rightEdge - newSize
      newY = bottomEdge - newSize
      break
    }
    case 'ne': {
      const maxSize = Math.min(imageSize.width - prev.x, bottomEdge)
      newSize = clampCropValue(Math.min(imageX - prev.x, bottomEdge - imageY), effectiveMin, maxSize)
      newY = bottomEdge - newSize
      break
    }
    case 'sw': {
      const maxSize = Math.min(rightEdge, imageSize.height - prev.y)
      newSize = clampCropValue(Math.min(rightEdge - imageX, imageY - prev.y), effectiveMin, maxSize)
      newX = rightEdge - newSize
      break
    }
    case 'se': {
      const maxSize = Math.min(imageSize.width - prev.x, imageSize.height - prev.y)
      newSize = clampCropValue(Math.min(imageX - prev.x, imageY - prev.y), effectiveMin, maxSize)
      break
    }
    case 'n': {
      const maxSize = Math.min(bottomEdge, imageSize.width)
      newSize = clampCropValue(bottomEdge - imageY, effectiveMin, maxSize)
      newY = bottomEdge - newSize
      newX = clampCropValue(prev.x, 0, imageSize.width - newSize)
      break
    }
    case 's': {
      const maxSize = Math.min(imageSize.height - prev.y, imageSize.width)
      newSize = clampCropValue(imageY - prev.y, effectiveMin, maxSize)
      newX = clampCropValue(prev.x, 0, imageSize.width - newSize)
      break
    }
    case 'e': {
      const maxSize = Math.min(imageSize.width - prev.x, imageSize.height)
      newSize = clampCropValue(imageX - prev.x, effectiveMin, maxSize)
      newY = clampCropValue(prev.y, 0, imageSize.height - newSize)
      break
    }
    case 'w': {
      const maxSize = Math.min(rightEdge, imageSize.height)
      newSize = clampCropValue(rightEdge - imageX, effectiveMin, maxSize)
      newX = rightEdge - newSize
      newY = clampCropValue(prev.y, 0, imageSize.height - newSize)
      break
    }
  }

  newSize = Math.min(newSize, maxPossibleSize)
  newX = clampCropValue(newX, 0, Math.max(0, imageSize.width - newSize))
  newY = clampCropValue(newY, 0, Math.max(0, imageSize.height - newSize))
  newSize = Math.min(newSize, imageSize.width - newX, imageSize.height - newY)

  return { x: newX, y: newY, size: newSize }
}

/**
 * Compute a safe preview scale factor for ImageCropper without ever dividing by zero
 * and respecting narrow mobile viewports.
 */
export function computeResponsiveCropScale(
  imageSize: ImageDimensions,
  maxPreviewDimension: number = 400
): number {
  if (imageSize.width <= 0 || imageSize.height <= 0 || maxPreviewDimension <= 0) {
    return 1
  }
  return Math.min(
    maxPreviewDimension / imageSize.width,
    maxPreviewDimension / imageSize.height,
    1
  )
}
