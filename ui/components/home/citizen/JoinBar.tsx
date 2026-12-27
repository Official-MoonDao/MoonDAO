import { useEffect, useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import CitizenButton from './CitizenButton'
import { yearPrice } from './yearPrice'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

// Each of these has its own join button, or is the footer, which the bar must not cover.
const HIDE_OVER =
  '[data-cta-location="hero"], #become-a-citizen, [data-cta-location="close"], footer'

/** Follows visitors down the page with the one action it asks for. */
export default function JoinBar({ offer }: { offer: CitizenOffer }) {
  const [shown, setShown] = useState(false)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    const covered = new Set<Element>()
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) covered.add(target)
        else covered.delete(target)
      }
      setShown(covered.size === 0)
    })
    document.querySelectorAll(HIDE_OVER).forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  if (offer.isCitizen || closed) return null

  return (
    <aside
      className={`${s.bar} fixed`}
      data-shown={shown}
      data-testid="join-bar"
      data-cta-location="bar"
      aria-label="Join MoonDAO"
    >
      <div className={`${styles.wrap} ${s.barRow}`}>
        <button
          type="button"
          className={s.barClose}
          onClick={() => setClosed(true)}
          aria-label="Close"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        </button>
        <p className={s.barPrice}>{yearPrice(offer)}</p>
        <CitizenButton href={offer.ctaHref} className={s.barButton}>
          {offer.ctaLabel}
        </CitizenButton>
      </div>
    </aside>
  )
}
