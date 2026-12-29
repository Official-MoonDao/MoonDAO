import Link from 'next/link'
import p from '@/components/deprize/Prize.module.css'
import home from '@/components/home/citizen/CitizenHome.module.css'

/** Goal id of the First Tracks race in the atlas dataset. */
export const FIRST_TRACKS_RACE_GOAL_ID = 'shared-first-tracks'

/**
 * Entry point into the First Tracks game from the First Tracks race surfaces:
 * the prize page ("Can you drive it?") and the Moon Base atlas race panel
 * ("Try to drive it").
 */
export default function FirstTracksTeaser({ variant }: { variant: 'prize' | 'atlas' }) {
  if (variant === 'atlas') {
    return (
      <Link
        href="/rover"
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-sky-300/30 bg-sky-300/10 px-3 py-2 text-sm font-semibold text-sky-100 transition hover:border-sky-300/60 hover:bg-sky-300/20"
      >
        Try to drive it
        <span aria-hidden>→</span>
      </Link>
    )
  }
  return (
    <section className={p.play}>
      <div>
        <h2 className={p.panelTitle}>Can you drive it?</h2>
        <p>
          Play Lunar Rover: First Tracks. Drive a rover off its lander and across the Moon through a
          real signal delay. Every command arrives late.
        </p>
      </div>
      <Link href="/rover" className={home.ghost}>
        Play the game
      </Link>
    </section>
  )
}
