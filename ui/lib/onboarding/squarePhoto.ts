import { computeAutoSquareCrop, type SquareCropArea } from './cropGeometry'

export const MAX_PHOTO_SIZE = 1024
const JPEG_QUALITY = 0.9

function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () =>
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? resolve(image)
        : reject(new Error('Image has no size'))
    image.onerror = () => reject(new Error('Image could not be decoded'))
    image.src = url
  })
}

/**
 * Crop to a square JPEG of at most 1024px. Decoding goes through an Image
 * element because browsers apply EXIF orientation there.
 */
export async function createSquarePhoto(
  source: Blob,
  { crop, name = 'photo.jpg' }: { crop?: SquareCropArea; name?: string } = {}
): Promise<{ file: File; crop: SquareCropArea }> {
  const url = URL.createObjectURL(source)
  try {
    const image = await decodeImage(url)
    const area =
      crop ?? computeAutoSquareCrop({ width: image.naturalWidth, height: image.naturalHeight })

    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.max(1, Math.min(MAX_PHOTO_SIZE, Math.round(area.size)))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is unavailable')

    // JPEG has no alpha channel, so transparent pixels would turn black.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      image,
      area.x,
      area.y,
      area.size,
      area.size,
      0,
      0,
      canvas.width,
      canvas.height
    )

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    )
    if (!blob) throw new Error('Image could not be encoded')
    return { file: new File([blob], name, { type: 'image/jpeg' }), crop: area }
  } finally {
    URL.revokeObjectURL(url)
  }
}
