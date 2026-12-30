// The layers of the hero painting: the arrival scene as first rendered, before its print
// colors, graded for night and for first light. The Earth is NASA's Apollo 17 photograph
// AS17-148-22727. Positions are fractions of the picture, measured when it was painted.
// The finished picture itself is HERO_SCENE in const/citizenHomeContent.
export type HeroArtLayers = {
  size: { w: number; h: number }
  night: string
  maps: string
  figure: string
  earth: { x: number; y: number; r: number }
  sun: { x: number; y: number }
}

const DIR = '/assets/home-hero/firstlight'

export const HERO_ART: Record<'land' | 'tall', HeroArtLayers> = {
  land: {
    size: { w: 2304, h: 1728 },
    night: `${DIR}-land-night.webp`,
    maps: `${DIR}-land-maps.webp`,
    figure: `${DIR}-land-figure.webp`,
    earth: { x: 0.8123, y: 0.296, r: 0.064 },
    sun: { x: 0.752, y: 0.4601 },
  },
  tall: {
    size: { w: 1080, h: 1920 },
    night: `${DIR}-tall-night.webp`,
    maps: `${DIR}-tall-maps.webp`,
    figure: `${DIR}-tall-figure.webp`,
    earth: { x: 0.7282, y: 0.4539, r: 0.0487 },
    sun: { x: 0.8, y: 0.5208 },
  },
}
