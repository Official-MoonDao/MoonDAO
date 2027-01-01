import { RefObject, useEffect, useState } from 'react'
import JoinBarFrame from './JoinBarFrame'

type StickyJoinBarProps = {
  price: string
  note?: string
  cta?: string
  href: string
  /** Show the bar once this element has scrolled out of view (the hero CTA). */
  showAfter: RefObject<HTMLElement>
  /** Hide the bar while this element is on screen (the offer card). */
  hideWhile: RefObject<HTMLElement>
}

/**
 * Mobile-only bottom bar that keeps "Become a Citizen" in reach after the
 * hero button scrolls away. Hidden on larger screens and over the offer card.
 */
export default function StickyJoinBar({
  price,
  note = '12-month Citizenship',
  cta = 'Become a Citizen',
  href,
  showAfter,
  hideWhile,
}: StickyJoinBarProps) {
  const [pastHero, setPastHero] = useState(false)
  const [offerVisible, setOfferVisible] = useState(false)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observers: IntersectionObserver[] = []
    if (showAfter.current) {
      const o = new IntersectionObserver(([entry]) =>
        setPastHero(!entry.isIntersecting && entry.boundingClientRect.top < 0)
      )
      o.observe(showAfter.current)
      observers.push(o)
    }
    if (hideWhile.current) {
      const o = new IntersectionObserver(([entry]) => setOfferVisible(entry.isIntersecting))
      o.observe(hideWhile.current)
      observers.push(o)
    }
    return () => observers.forEach((o) => o.disconnect())
  }, [showAfter, hideWhile])

  return (
    <JoinBarFrame
      shown={pastHero && !offerVisible}
      ctaLocation="paid_landing_sticky"
      title={price}
      note={note}
      href={href}
      cta={cta}
    />
  )
}
