import { useEffect, useSyncExternalStore } from 'react'

/** The banners that can sit at the bottom of the screen, most urgent first. */
export const BANNERS = ['election', 'project', 'mission'] as const
export type BannerName = (typeof BANNERS)[number]

/**
 * Pages with something of their own along the bottom edge, or that ask for one thing only.
 * A banner would cover it. The homepage and /join have the join bar, /dude-perfect one of its
 * own, a mission its Contribute button, /projects its vote, and the moonbase its year slider.
 */
const NO_BANNER_PATHS = [
  '/',
  '/citizen',
  '/dude-perfect',
  '/join',
  '/mission/[tokenId]',
  '/moonbase',
  '/projects',
]
const NO_BANNER_UNDER = ['/moonbase/']

export function pageTakesBanners(pathname: string): boolean {
  return (
    !NO_BANNER_PATHS.includes(pathname) &&
    !NO_BANNER_UNDER.some((prefix) => pathname.startsWith(prefix))
  )
}

const waiting = new Set<BannerName>()
const listeners = new Set<() => void>()

const announce = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const front = () => BANNERS.find((name) => waiting.has(name)) ?? null

/** True while this banner may show. There is room for one, so the most urgent goes first. */
export function useBannerSlot(name: BannerName, wanted: boolean): boolean {
  useEffect(() => {
    if (!wanted) return
    waiting.add(name)
    announce()
    return () => {
      waiting.delete(name)
      announce()
    }
  }, [name, wanted])

  return useSyncExternalStore(subscribe, front, () => null) === name && wanted
}
