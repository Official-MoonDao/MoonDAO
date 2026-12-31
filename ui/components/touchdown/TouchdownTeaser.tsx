import Link from 'next/link'
import p from '@/components/deprize/Prize.module.css'
import home from '@/components/home/citizen/CitizenHome.module.css'
import base from '@/components/moonbase/BasePanel.module.css'

/** Goal id of the Touchdown race in the atlas dataset. */
export const TOUCHDOWN_RACE_GOAL_ID = 'shared-next-landing'

/**
 * Entry point into the Touchdown game from the Touchdown race surfaces:
 * the prize page ("Can you land it?") and the Moon Base atlas race panel
 * ("Try to land it").
 */
export default function TouchdownTeaser({ variant }: { variant: 'prize' | 'atlas' }) {
  if (variant === 'atlas') {
    return (
      <Link href="/touchdown" className={base.text}>
        Try to land it yourself
      </Link>
    )
  }
  return (
    <section className={p.play}>
      <div>
        <h2 className={p.panelTitle}>Can you land it?</h2>
        <p>
          Fly the one-minute Touchdown game: brake from orbit and set a lander down upright. Real
          landers tip over too.
        </p>
      </div>
      <Link href="/touchdown" className={home.ghost}>
        Play the game
      </Link>
    </section>
  )
}
