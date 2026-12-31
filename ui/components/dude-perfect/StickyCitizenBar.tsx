import { useEffect, useState } from 'react'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'
import JoinBarFrame from '@/components/citizenship/JoinBarFrame'
import { yearPrice } from '@/components/home/citizen/yearPrice'

/**
 * Mobile-only bar that keeps the primary action in reach once the hero has
 * scrolled away. It hides again while the offer section is on screen, where
 * the same button is already visible.
 */
export default function StickyCitizenBar({ offer }: { offer: CitizenOffer }) {
  const [pastHero, setPastHero] = useState(false)
  const [offerVisible, setOfferVisible] = useState(false)

  useEffect(() => {
    const hero = document.getElementById('dp-hero')
    if (!hero) return

    const heroObserver = new IntersectionObserver(([entry]) => setPastHero(!entry.isIntersecting), {
      threshold: 0,
    })
    heroObserver.observe(hero)

    let offerObserver: IntersectionObserver | undefined
    const observeOffer = (offerEl: HTMLElement) => {
      offerObserver = new IntersectionObserver(([entry]) => setOfferVisible(entry.isIntersecting))
      offerObserver.observe(offerEl)
    }

    const offerEl = document.getElementById('join')
    let offerWatcher: MutationObserver | undefined
    if (offerEl) {
      observeOffer(offerEl)
    } else {
      // OfferSection is code-split; its skeleton has no #join, so client-side
      // navigations can mount this bar before the offer node exists.
      offerWatcher = new MutationObserver(() => {
        const el = document.getElementById('join')
        if (!el) return
        observeOffer(el)
        offerWatcher?.disconnect()
      })
      offerWatcher.observe(document.body, { childList: true, subtree: true })
    }

    return () => {
      heroObserver.disconnect()
      offerObserver?.disconnect()
      offerWatcher?.disconnect()
    }
  }, [])

  return (
    <JoinBarFrame
      shown={pastHero && !offerVisible}
      ctaLocation="dp_sticky"
      title={offer.isCitizen ? "You're already a Citizen" : yearPrice(offer)}
      href={offer.ctaHref}
      cta={offer.ctaLabel}
    />
  )
}
