import { useEffect, useState } from 'react'

/** False while the page scrolls down, true at the top or when scrolling up. */
export default function useHideOnScrollDown() {
  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    // Kept out of state: storing it there re-rendered the whole bar on every scroll event.
    let lastScrollY = window.scrollY

    const handleScroll = () => {
      const currentScrollY = window.scrollY
      if (currentScrollY < 10 || currentScrollY < lastScrollY) {
        setIsVisible(true)
      } else if (currentScrollY > lastScrollY && currentScrollY > 100) {
        setIsVisible(false)
      }
      lastScrollY = currentScrollY
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return isVisible
}
