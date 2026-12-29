import { useEffect, useState } from 'react'

// Tailwind's `xl`, where Layout swaps the mobile bar for the desktop one.
const DESKTOP = '(min-width: 1280px)'

/**
 * Which of the two navigation bars to mount. Each holds a wallet button that polls
 * balances, so the one CSS is hiding shouldn't run.
 *
 * Both are in the server's HTML, which can't know the screen. A bar that has been on
 * screen stays mounted: wallet dialogs live inside it, and turning a tablet must not
 * close one halfway through a payment.
 */
export function useNavBars(): { mobile: boolean; desktop: boolean } {
  const [bars, setBars] = useState({ mobile: true, desktop: true })

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP)
    setBars({ mobile: !desktop.matches, desktop: desktop.matches })
    const onChange = () =>
      setBars((shown) => ({
        mobile: shown.mobile || !desktop.matches,
        desktop: shown.desktop || desktop.matches,
      }))
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [])

  return bars
}
