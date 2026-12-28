const LOGO_SIZE = 1024
const LOGO_PADDING = 0.1
const LIGHT_BACKGROUND = '#ffffff'
const DARK_BACKGROUND = '#0d1022'

/**
 * A background the logo stays visible on. A logo with its own background keeps
 * that colour out to the edges. A transparent one gets white, or navy when the
 * logo itself is light.
 */
export function logoBackground(pixels: Uint8ClampedArray, width: number, height: number): string {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((i) => i * 4)
  if (corners.every((i) => pixels[i + 3] > 250)) {
    const [r, g, b] = [0, 1, 2].map((channel) =>
      Math.round(corners.reduce((sum, i) => sum + pixels[i + channel], 0) / corners.length)
    )
    return `rgb(${r}, ${g}, ${b})`
  }

  let weight = 0
  let light = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]
    weight += alpha
    light += alpha * (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2])
  }
  return weight > 0 && light / weight > 190 ? DARK_BACKGROUND : LIGHT_BACKGROUND
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The image could not be decoded.'))
    image.src = url
  })
}

/** Fits any uploaded logo, uncropped, into the square the team card shows. */
export async function prepareTeamLogo(file: File): Promise<File> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    // An SVG without a size reports 0 in some browsers.
    const width = image.naturalWidth || LOGO_SIZE
    const height = image.naturalHeight || LOGO_SIZE

    const canvas = document.createElement('canvas')
    canvas.width = LOGO_SIZE
    canvas.height = LOGO_SIZE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot draw images.')

    const sampleScale = Math.min(1, 256 / Math.max(width, height))
    const sampleWidth = Math.max(1, Math.round(width * sampleScale))
    const sampleHeight = Math.max(1, Math.round(height * sampleScale))
    context.drawImage(image, 0, 0, sampleWidth, sampleHeight)
    const { data } = context.getImageData(0, 0, sampleWidth, sampleHeight)

    const isOpaque = data.every((value, i) => i % 4 !== 3 || value > 250)
    const box = LOGO_SIZE * (isOpaque ? 1 : 1 - LOGO_PADDING * 2)
    const scale = box / Math.max(width, height)

    context.fillStyle = logoBackground(data, sampleWidth, sampleHeight)
    context.fillRect(0, 0, LOGO_SIZE, LOGO_SIZE)
    context.drawImage(
      image,
      (LOGO_SIZE - width * scale) / 2,
      (LOGO_SIZE - height * scale) / 2,
      width * scale,
      height * scale
    )

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The logo could not be saved.')
    return new File([blob], `${file.name.replace(/\.\w+$/, '')}.png`, { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
