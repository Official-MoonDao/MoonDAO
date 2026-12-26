/** Tiled print grain laid over a section's artwork, so it looks like a scanned page. */
export default function PrintGrain({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 bg-[url('/assets/citizenship-seat/grain.png')] bg-[length:180px_180px] ${className}`}
    />
  )
}
