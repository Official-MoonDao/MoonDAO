import type { ProjectType } from '@/lib/lunar-atlas/types'

/** "2027", "2030–2032", "by 2030", "from 2028", or nothing when the goal has no dates. */
export function targetYears(window?: { from?: string; to?: string }): string | undefined {
  const from = window?.from?.trim()
  const to = window?.to?.trim()
  if (from && to) return from === to ? from : `${from}–${to}`
  if (to) return `by ${to}`
  if (from) return `from ${from}`
  return undefined
}

export type PrizeArtwork = { src: string; focus: string }

const GOAL_ARTWORK: Record<string, PrizeArtwork> = {
  'shared-next-landing': { src: '/assets/home-base/land.webp', focus: '16% 60%' },
  'shared-first-tracks': { src: '/assets/home-base/drive.webp', focus: '32% 62%' },
  'shared-ice': { src: '/assets/home-base/night.webp', focus: '58% 62%' },
  'shared-night-shift': { src: '/assets/home-base/base.webp', focus: '92% 66%' },
}

const CATEGORY_ARTWORK: Partial<Record<ProjectType, PrizeArtwork>> = {
  habitat: { src: '/moonbase-tour/habitat.webp', focus: '50% 50%' },
  power: { src: '/moonbase-tour/power.webp', focus: '50% 50%' },
  comms_pnt: { src: '/moonbase-tour/comms.webp', focus: '50% 50%' },
  rover: { src: '/moonbase-tour/rover.webp', focus: '60% 40%' },
  lander: { src: '/moonbase-tour/lander.webp', focus: '45% 50%' },
}

/** The whole base, for the list of prizes and for a prize with no picture of its own. */
export const BASE_ARTWORK: PrizeArtwork = {
  src: '/assets/home-base/night.webp',
  focus: '20% 60%',
}

/** Header picture for a prize. */
export function prizeArtwork(goalId?: string, category?: ProjectType): PrizeArtwork {
  return (
    (goalId && GOAL_ARTWORK[goalId]) || (category && CATEGORY_ARTWORK[category]) || BASE_ARTWORK
  )
}
