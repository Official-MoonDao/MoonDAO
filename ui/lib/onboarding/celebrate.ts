import confetti from 'canvas-confetti'

/** Three short bursts for a new citizen. Nothing for people who prefer less motion. */
export function celebrate() {
  if (typeof window === 'undefined') return
  const fire = (originY: number, particleCount: number, spread: number) =>
    confetti({
      particleCount,
      spread,
      origin: { y: originY },
      shapes: ['circle', 'star'],
      colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
      disableForReducedMotion: true,
    })
  fire(0.6, 160, 100)
  setTimeout(() => fire(0.7, 120, 120), 250)
  setTimeout(() => fire(0.5, 100, 90), 550)
}
